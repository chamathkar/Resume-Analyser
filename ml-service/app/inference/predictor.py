"""Production inference wrapper for the versioned XGBoost + SentenceTransformer model."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Sequence

import numpy as np
from sentence_transformers import SentenceTransformer
from xgboost import XGBRegressor

from app.feature_engineering.features import (
    ALL_FEATURE_GROUPS,
    EMBEDDING_MODEL_NAME,
    build_feature_matrix,
    compare_skills,
    cosine_similarity_rows,
    score_to_band,
)
from app.feature_engineering.text_cleaning import clean_text_for_embedding, normalize_skill
from app.parsers.skill_extractor import SkillExtractor, extract_evidence_snippets


@dataclass
class PredictionResult:
    """Structured prediction payload returned by ResumeMatchPredictor."""

    match_score: float
    match_band: str
    score_type: str
    matched_skills: list[str]
    skills_not_identified: list[str]
    related_skills: list[dict[str, Any]]
    evidence: list[dict[str, str]]
    cosine_similarity: float
    skill_coverage: float
    model_version: str
    limitations_notice: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "match_score": self.match_score,
            "match_band": self.match_band,
            "score_type": self.score_type,
            "matched_skills": self.matched_skills,
            "skills_not_identified": self.skills_not_identified,
            "related_skills": self.related_skills,
            "evidence": self.evidence,
            "cosine_similarity": self.cosine_similarity,
            "skill_coverage": self.skill_coverage,
            "model_version": self.model_version,
            "limitations_notice": self.limitations_notice,
        }


class ResumeMatchPredictor:
    """Loads a frozen model artifact once and runs reproducible match predictions."""

    def __init__(
        self,
        model: XGBRegressor,
        embedder: SentenceTransformer,
        skill_extractor: SkillExtractor | None,
        metadata: dict[str, Any],
    ) -> None:
        self.model = model
        self.embedder = embedder
        self.skill_extractor = skill_extractor
        self.metadata = metadata
        self.model_version = str(metadata.get("model_version", "resume-match-v1"))
        self.feature_groups = tuple(metadata.get("feature_groups", ALL_FEATURE_GROUPS))
        self.limitations_notice = str(
            metadata.get(
                "limitations_notice",
                "Estimated resume-job match score trained on AI-generated match scores across 23 job templates. "
                "Advisory only; does not predict hiring outcomes.",
            )
        )

    @classmethod
    def from_model_dir(cls, model_dir: str | Path) -> "ResumeMatchPredictor":
        model_path = Path(model_dir)
        meta_path = model_path / "model_metadata.json"
        if not meta_path.exists():
            raise FileNotFoundError(f"Missing model metadata file: {meta_path}")

        with meta_path.open("r", encoding="utf-8") as fh:
            metadata = json.load(fh)

        xgb_file = model_path / metadata.get("model_file", "xgb_resume_match.json")
        model = XGBRegressor()
        model.load_model(str(xgb_file))

        emb_name = metadata.get("embedding_model_name", EMBEDDING_MODEL_NAME)
        embedder = SentenceTransformer(emb_name)

        vocab_file = model_path / metadata.get("skill_vocab_file", "skill_vocabulary.json")
        skill_extractor = SkillExtractor.from_json(vocab_file) if vocab_file.exists() else None

        return cls(
            model=model,
            embedder=embedder,
            skill_extractor=skill_extractor,
            metadata=metadata,
        )

    def _find_related_skills(
        self,
        resume_skills: Sequence[str],
        missing_skills: Sequence[str],
        threshold: float = 0.62,
    ) -> list[dict[str, Any]]:
        if not resume_skills or not missing_skills:
            return []
        res_embs = self.embedder.encode(list(resume_skills), normalize_embeddings=True)
        miss_embs = self.embedder.encode(list(missing_skills), normalize_embeddings=True)
        sim_matrix = np.matmul(miss_embs, res_embs.T)

        related: list[dict[str, Any]] = []
        for idx, req_skill in enumerate(missing_skills):
            best_col = int(np.argmax(sim_matrix[idx]))
            best_sim = float(sim_matrix[idx, best_col])
            if best_sim >= threshold:
                related.append(
                    {
                        "required_skill": req_skill,
                        "related_resume_skill": resume_skills[best_col],
                        "similarity": round(best_sim, 3),
                    }
                )
        return related

    def predict(
        self,
        resume_text: str,
        job_text: str,
        resume_skills: Sequence[str] | None = None,
        required_skills: Sequence[str] | None = None,
    ) -> PredictionResult:
        """Predict estimated resume-job match score and produce skill/evidence breakdown."""
        cleaned_resume = clean_text_for_embedding(resume_text)
        cleaned_job = clean_text_for_embedding(job_text)
        if not cleaned_resume or not cleaned_job:
            raise ValueError("Both resume_text and job_text must be non-empty.")

        if resume_skills is None:
            res_sk = self.skill_extractor.extract_skills(resume_text) if self.skill_extractor else []
        else:
            res_sk = [normalize_skill(s) for s in resume_skills if normalize_skill(s)]

        if required_skills is None:
            req_sk = self.skill_extractor.extract_skills(job_text) if self.skill_extractor else []
        else:
            req_sk = [normalize_skill(s) for s in required_skills if normalize_skill(s)]

        embeddings = self.embedder.encode(
            [cleaned_resume, cleaned_job],
            normalize_embeddings=False,
        )
        res_emb = np.asarray(embeddings[0:1], dtype=np.float32)
        job_emb = np.asarray(embeddings[1:2], dtype=np.float32)

        features = build_feature_matrix(
            resume_embeddings=res_emb,
            job_embeddings=job_emb,
            resume_skills_batch=[res_sk],
            required_skills_batch=[req_sk],
            feature_groups=self.feature_groups,
        )

        raw_pred = float(self.model.predict(features)[0])
        clipped_score = round(float(np.clip(raw_pred, 0.0, 100.0)), 2)

        comp = compare_skills(res_sk, req_sk)
        cos_sim = float(cosine_similarity_rows(res_emb, job_emb)[0])
        related = self._find_related_skills(comp.resume_skills, comp.skills_not_identified)
        evidence = extract_evidence_snippets(resume_text, comp.matched_skills or comp.resume_skills)

        return PredictionResult(
            match_score=clipped_score,
            match_band=score_to_band(clipped_score),
            score_type="estimated_resume_job_match",
            matched_skills=comp.matched_skills,
            skills_not_identified=comp.skills_not_identified,
            related_skills=related,
            evidence=evidence,
            cosine_similarity=round(cos_sim, 4),
            skill_coverage=round(comp.skill_coverage, 4),
            model_version=self.model_version,
            limitations_notice=self.limitations_notice,
        )
