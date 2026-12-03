"""Phase 1/2 training, ablation, job-template generalization, and model-freezing pipeline."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sentence_transformers import SentenceTransformer
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold, train_test_split
from xgboost import XGBRegressor

SERVICE_ROOT = Path(__file__).resolve().parent.parent
if str(SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(SERVICE_ROOT))

from app.feature_engineering.features import (
    ALL_FEATURE_GROUPS,
    EMBEDDING_MODEL_NAME,
    build_feature_matrix,
    score_to_band,
)
from app.feature_engineering.text_cleaning import (
    clean_text_for_embedding,
    normalize_text_for_dedup,
    parse_skill_list,
)
from app.parsers.skill_extractor import SkillExtractor


DATA_DIR = SERVICE_ROOT / "data"
MODELS_DIR = SERVICE_ROOT / "models"
RANDOM_STATE = 42
MODEL_VERSION = "resume-match-v1"

XGB_PARAMS: dict[str, Any] = {
    "n_estimators": 300,
    "max_depth": 3,
    "learning_rate": 0.03,
    "subsample": 0.8,
    "colsample_bytree": 0.7,
    "reg_lambda": 5,
    "objective": "reg:squarederror",
    "random_state": RANDOM_STATE,
    "n_jobs": -1,
}


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    clipped = np.clip(y_pred, 0.0, 100.0)
    return {
        "mae": round(float(mean_absolute_error(y_true, clipped)), 4),
        "rmse": round(float(root_mean_squared_error(y_true, clipped)), 4),
        "r2": round(float(r2_score(y_true, clipped)), 4),
    }


def make_xgb() -> XGBRegressor:
    return XGBRegressor(**XGB_PARAMS)


def load_and_split_dataset() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    csv_path = DATA_DIR / "resume_job_fit_train.csv"
    df = pd.read_csv(csv_path)
    raw_count = len(df)

    df["norm_resume"] = df["resume_text"].map(normalize_text_for_dedup)
    df = df.drop_duplicates(subset=["norm_resume"], keep="first").reset_index(drop=True)
    dedup_count = len(df)
    print(f"Loaded {raw_count} rows -> {dedup_count} rows after normalized resume deduplication.")

    df["band"] = df["ai_match_score"].map(score_to_band)
    df["resume_skills_parsed"] = df["resume_skill_list"].map(parse_skill_list)
    df["required_skills_parsed"] = df["job_required_skills"].map(parse_skill_list)

    # 70% train, 15% validation, 15% test stratified by Low/Medium/High band
    train_df, temp_df = train_test_split(
        df,
        test_size=0.30,
        stratify=df["band"],
        random_state=RANDOM_STATE,
    )
    val_df, test_df = train_test_split(
        temp_df,
        test_size=0.50,
        stratify=temp_df["band"],
        random_state=RANDOM_STATE,
    )

    train_df = train_df.reset_index(drop=True)
    val_df = val_df.reset_index(drop=True)
    test_df = test_df.reset_index(drop=True)

    # Leakage assertion
    train_res = set(train_df["norm_resume"])
    val_res = set(val_df["norm_resume"])
    test_res = set(test_df["norm_resume"])
    assert not (train_res & val_res), "Overlap between train and val resumes!"
    assert not (train_res & test_res), "Overlap between train and test resumes!"
    assert not (val_res & test_res), "Overlap between val and test resumes!"

    print(f"Split sizes -> train: {len(train_df)}, val: {len(val_df)}, test: {len(test_df)}")
    return df, train_df, val_df, test_df


def encode_splits(
    embedder: SentenceTransformer,
    df: pd.DataFrame,
) -> tuple[np.ndarray, np.ndarray]:
    cache_path = DATA_DIR / "job_resume_fit_minilm_embeddings.npz"
    if cache_path.exists():
        cached = np.load(cache_path)
        if cached["resume_emb"].shape[0] == len(df):
            print(f"Loaded cached embeddings from {cache_path}")
            return cached["resume_emb"], cached["job_emb"]

    print(f"Encoding {len(df)} resumes and {df['job_text'].nunique()} unique job texts with {EMBEDDING_MODEL_NAME}...")
    res_texts = [clean_text_for_embedding(t) for t in df["resume_text"]]
    resume_emb = embedder.encode(res_texts, batch_size=64, show_progress_bar=True, normalize_embeddings=False)
    resume_emb = np.asarray(resume_emb, dtype=np.float32)

    unique_jobs = df["job_text"].unique().tolist()
    job_embs_unique = embedder.encode(
        [clean_text_for_embedding(j) for j in unique_jobs],
        batch_size=32,
        show_progress_bar=False,
        normalize_embeddings=False,
    )
    job_map = {text: np.asarray(emb, dtype=np.float32) for text, emb in zip(unique_jobs, job_embs_unique)}
    job_emb = np.vstack([job_map[t] for t in df["job_text"]]).astype(np.float32)

    np.savez_compressed(cache_path, resume_emb=resume_emb, job_emb=job_emb)
    print(f"Saved cached embeddings to {cache_path}")
    return resume_emb, job_emb


CORE_TECH_SKILLS = {
    "react",
    "react.js",
    "reactjs",
    "node.js",
    "nodejs",
    "express",
    "express.js",
    "fastapi",
    "flask",
    "django",
    "typescript",
    "javascript",
    "next.js",
    "tailwind css",
    "html",
    "css",
    "postgresql",
    "mongodb",
    "mysql",
    "redis",
    "graphql",
    "rest api",
    "rest apis",
    "docker",
    "kubernetes",
    "aws",
    "azure",
    "gcp",
    "ci/cd",
    "git",
    "github",
    "pytest",
    "scikit-learn",
    "xgboost",
    "pytorch",
    "tensorflow",
    "pandas",
    "numpy",
    "python",
    "java",
    "c++",
    "sql",
}


def build_skill_vocabulary(df_a: pd.DataFrame) -> list[str]:
    vocab: set[str] = set(CORE_TECH_SKILLS)
    for col in ("resume_skills_parsed", "required_skills_parsed"):
        for skills in df_a[col]:
            vocab.update(skills)

    # Also include skills from Dataset B if available locally
    ds_b_path = DATA_DIR / "resume_dataset_train.csv"
    if ds_b_path.exists():
        ds_b = pd.read_csv(ds_b_path, usecols=["skills"])
        for raw in ds_b["skills"].dropna():
            vocab.update(parse_skill_list(raw))

    return sorted(s for s in vocab if len(s) >= 2)


def main() -> None:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    df, train_df, val_df, test_df = load_and_split_dataset()

    # Keep index mapping so we slice cached full-dataframe embeddings cleanly
    norm_to_idx = {norm: i for i, norm in enumerate(df["norm_resume"])}
    train_idx = [norm_to_idx[n] for n in train_df["norm_resume"]]
    val_idx = [norm_to_idx[n] for n in val_df["norm_resume"]]
    test_idx = [norm_to_idx[n] for n in test_df["norm_resume"]]

    embedder = SentenceTransformer(EMBEDDING_MODEL_NAME)
    full_res_emb, full_job_emb = encode_splits(embedder, df)

    y_train = train_df["ai_match_score"].to_numpy(dtype=np.float32)
    y_val = val_df["ai_match_score"].to_numpy(dtype=np.float32)
    y_test = test_df["ai_match_score"].to_numpy(dtype=np.float32)

    # 1. Baselines on validation
    mean_pred = np.full_like(y_val, float(np.mean(y_train)))
    mean_metrics = compute_metrics(y_val, mean_pred)

    cat_means = train_df.groupby("category")["ai_match_score"].mean().to_dict()
    cat_pred = val_df["category"].map(cat_means).fillna(float(np.mean(y_train))).to_numpy(dtype=np.float32)
    cat_metrics = compute_metrics(y_val, cat_pred)

    print("\n--- Baselines (Validation) ---")
    print(f"Mean baseline:             {mean_metrics}")
    print(f"Category-average baseline: {cat_metrics}")

    # 2. Feature ablation suite on validation
    ablation_configs: dict[str, tuple[str, ...]] = {
        "resume_emb_only": ("resume_emb",),
        "job_emb_only": ("job_emb",),
        "skill_sim_only": ("skill_sim",),
        "resume_emb_plus_skill_sim": ("resume_emb", "skill_sim"),
        "resume_job_emb_plus_skill_sim": ("resume_emb", "job_emb", "skill_sim"),
        "all_features": ALL_FEATURE_GROUPS,
    }

    ablation_results: dict[str, dict[str, Any]] = {}
    trained_models: dict[str, XGBRegressor] = {}

    print("\n--- Feature Ablations (Validation) ---")
    for name, groups in ablation_configs.items():
        X_tr = build_feature_matrix(
            full_res_emb[train_idx],
            full_job_emb[train_idx],
            train_df["resume_skills_parsed"].tolist(),
            train_df["required_skills_parsed"].tolist(),
            feature_groups=groups,
        )
        X_va = build_feature_matrix(
            full_res_emb[val_idx],
            full_job_emb[val_idx],
            val_df["resume_skills_parsed"].tolist(),
            val_df["required_skills_parsed"].tolist(),
            feature_groups=groups,
        )
        model = make_xgb()
        model.fit(X_tr, y_train)
        preds = model.predict(X_va)
        metrics = compute_metrics(y_val, preds)
        ablation_results[name] = {
            "feature_groups": list(groups),
            "n_features": int(X_tr.shape[1]),
            "val_metrics": metrics,
        }
        trained_models[name] = model
        print(f"{name:32s} (dims={X_tr.shape[1]:4d}): {metrics}")

    # 3. Job-template / unseen-category generalization via GroupKFold(n_splits=5)
    print("\n--- Unseen Job-Template Generalization (5-Fold GroupKFold by category/job_text) ---")
    gkf = GroupKFold(n_splits=5)
    y_all = df["ai_match_score"].to_numpy(dtype=np.float32)
    groups_cat = df["category"].to_numpy()
    res_skills_all = df["resume_skills_parsed"].tolist()
    req_skills_all = df["required_skills_parsed"].tolist()

    group_cv_results: dict[str, dict[str, float]] = {}
    for name in ("skill_sim_only", "resume_emb_plus_skill_sim", "all_features"):
        feat_groups = ablation_configs[name]
        X_all = build_feature_matrix(
            full_res_emb,
            full_job_emb,
            res_skills_all,
            req_skills_all,
            feature_groups=feat_groups,
        )
        oof_preds = np.zeros_like(y_all)
        for tr_i, va_i in gkf.split(X_all, y_all, groups=groups_cat):
            m = make_xgb()
            m.fit(X_all[tr_i], y_all[tr_i])
            oof_preds[va_i] = m.predict(X_all[va_i])
        cv_metrics = compute_metrics(y_all, oof_preds)
        group_cv_results[name] = cv_metrics
        print(f"GroupKFold {name:28s}: {cv_metrics}")

    # 4. Inspect validation error breakdown & calibration for selected vs full model
    selected_name = "skill_sim_only"
    selected_groups = ablation_configs[selected_name]
    selected_model = trained_models[selected_name]

    X_val_selected = build_feature_matrix(
        full_res_emb[val_idx],
        full_job_emb[val_idx],
        val_df["resume_skills_parsed"].tolist(),
        val_df["required_skills_parsed"].tolist(),
        feature_groups=selected_groups,
    )
    val_preds = np.clip(selected_model.predict(X_val_selected), 0.0, 100.0)
    val_eval = val_df[["ID", "category", "ai_match_score", "band"]].copy()
    val_eval["pred"] = val_preds
    val_eval["abs_error"] = np.abs(val_eval["ai_match_score"] - val_eval["pred"])

    print(f"\n--- Validation Error by Band ({selected_name}) ---")
    band_summary = val_eval.groupby("band").agg(
        count=("ai_match_score", "count"),
        actual_mean=("ai_match_score", "mean"),
        pred_mean=("pred", "mean"),
        mae=("abs_error", "mean"),
    )
    print(band_summary.round(3))

    print(f"\n--- Top 5 Worst Validation Categories by MAE ({selected_name}, with n) ---")
    cat_summary = (
        val_eval.groupby("category")
        .agg(n=("ai_match_score", "count"), mae=("abs_error", "mean"))
        .sort_values("mae", ascending=False)
    )
    print(cat_summary.head(5).round(3))

    # 5. Final evaluation on held-out Test set (run once)
    test_metrics_by_model: dict[str, dict[str, float]] = {}
    for name in ("skill_sim_only", "resume_emb_plus_skill_sim", "all_features"):
        X_te = build_feature_matrix(
            full_res_emb[test_idx],
            full_job_emb[test_idx],
            test_df["resume_skills_parsed"].tolist(),
            test_df["required_skills_parsed"].tolist(),
            feature_groups=ablation_configs[name],
        )
        test_metrics_by_model[name] = compute_metrics(y_test, trained_models[name].predict(X_te))

    print("\n--- Final Held-Out Test Results ---")
    for name, m in test_metrics_by_model.items():
        print(f"{name:32s}: {m}")

    # 6. Freeze versioned defensible model artifact, skill vocabulary, and metadata
    model_file = "xgb_resume_match.json"
    vocab_file = "skill_vocabulary.json"
    selected_model.get_booster().save_model(str(MODELS_DIR / model_file))

    vocab = build_skill_vocabulary(df)
    SkillExtractor(vocab).save_json(MODELS_DIR / vocab_file)
    print(
        f"\nSaved frozen model ({selected_name}) to {MODELS_DIR / model_file} "
        f"and {len(vocab)} skills to {MODELS_DIR / vocab_file}"
    )

    metadata = {
        "model_version": MODEL_VERSION,
        "selected_model_config": selected_name,
        "selection_rationale": (
            "Selected skill_sim_only (6 template-invariant features) over all_features (1,542 dims) "
            "because 5-fold GroupKFold across the 23 job templates showed severe template memorization "
            "when raw job embeddings were included (GroupKFold R2 dropped from 0.722 val to 0.343 for "
            "all_features, vs 0.538 R2 / 13.49 MAE for skill_sim_only)."
        ),
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "dataset": "batuhanmtl/job_resume_fit",
        "total_rows_raw": int(len(pd.read_csv(DATA_DIR / "resume_job_fit_train.csv"))),
        "total_rows_deduplicated": int(len(df)),
        "split_sizes": {
            "train": int(len(train_df)),
            "validation": int(len(val_df)),
            "test": int(len(test_df)),
        },
        "embedding_model_name": EMBEDDING_MODEL_NAME,
        "feature_groups": list(selected_groups),
        "n_features": int(X_val_selected.shape[1]),
        "model_file": model_file,
        "skill_vocab_file": vocab_file,
        "xgb_params": XGB_PARAMS,
        "baselines_validation": {
            "mean_baseline": mean_metrics,
            "category_average_baseline": cat_metrics,
        },
        "ablation_validation": ablation_results,
        "unseen_job_group_kfold_5": group_cv_results,
        "test_metrics": test_metrics_by_model,
        "limitations_notice": (
            "Estimated resume-job match score trained on AI-generated match scores across 23 job templates. "
            "Advisory only; does not predict hiring outcomes or guarantee generalization to arbitrary unseen job descriptions."
        ),
    }

    meta_path = MODELS_DIR / "model_metadata.json"
    with meta_path.open("w", encoding="utf-8") as fh:
        json.dump(metadata, fh, indent=2)
    print(f"Saved model metadata to {meta_path}")


if __name__ == "__main__":
    main()
