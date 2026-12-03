"""Shared feature engineering for resume-job matching."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Sequence

import numpy as np


EMBEDDING_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_DIM = 384

SCALAR_FEATURE_NAMES = (
    "cosine_similarity",
    "skill_coverage",
    "skill_jaccard",
    "resume_skill_count",
    "required_skill_count",
    "matched_skill_count",
)

ALL_FEATURE_GROUPS = (
    "resume_emb",
    "job_emb",
    "interaction_emb",
    "skill_sim",
)


@dataclass(frozen=True)
class SkillComparison:
    """Structured result of comparing normalized resume and job skill sets."""

    resume_skills: list[str]
    required_skills: list[str]
    matched_skills: list[str]
    skills_not_identified: list[str]
    skill_coverage: float
    skill_jaccard: float
    resume_skill_count: int
    required_skill_count: int
    matched_skill_count: int


def compare_skills(
    resume_skills: Sequence[str],
    required_skills: Sequence[str],
) -> SkillComparison:
    """Compare normalized resume skills against required job skills."""
    res_list = list(dict.fromkeys(s.strip().lower() for s in resume_skills if s and s.strip()))
    req_list = list(dict.fromkeys(s.strip().lower() for s in required_skills if s and s.strip()))

    res_set = set(res_list)
    req_set = set(req_list)

    matched = [s for s in req_list if s in res_set]
    missing = [s for s in req_list if s not in res_set]
    union_count = len(res_set | req_set)

    matched_count = len(matched)
    req_count = len(req_list)
    res_count = len(res_list)

    coverage = float(matched_count / req_count) if req_count > 0 else 0.0
    jaccard = float(matched_count / union_count) if union_count > 0 else 0.0

    return SkillComparison(
        resume_skills=res_list,
        required_skills=req_list,
        matched_skills=matched,
        skills_not_identified=missing,
        skill_coverage=coverage,
        skill_jaccard=jaccard,
        resume_skill_count=res_count,
        required_skill_count=req_count,
        matched_skill_count=matched_count,
    )


def cosine_similarity_rows(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Compute row-wise cosine similarity safely for 2D arrays."""
    a_arr = np.asarray(a, dtype=np.float32)
    b_arr = np.asarray(b, dtype=np.float32)
    dot = np.sum(a_arr * b_arr, axis=1)
    norm_a = np.linalg.norm(a_arr, axis=1)
    norm_b = np.linalg.norm(b_arr, axis=1)
    denom = norm_a * norm_b
    sim = np.where(denom > 1e-12, dot / np.maximum(denom, 1e-12), 0.0)
    return sim.astype(np.float32)


def build_feature_matrix(
    resume_embeddings: np.ndarray,
    job_embeddings: np.ndarray,
    resume_skills_batch: Sequence[Sequence[str]],
    required_skills_batch: Sequence[Sequence[str]],
    feature_groups: Iterable[str] = ALL_FEATURE_GROUPS,
) -> np.ndarray:
    """Construct the feature matrix from embeddings and skill lists.

    Full feature layout (1,542 columns):
      - resume_emb: 384 dims
      - job_emb: 384 dims
      - interaction_emb: abs_diff (384) + elementwise_prod (384)
      - skill_sim: cosine_similarity, skill_coverage, skill_jaccard,
                   resume_skill_count, required_skill_count, matched_skill_count
    """
    groups = tuple(feature_groups)
    unknown = set(groups) - set(ALL_FEATURE_GROUPS)
    if unknown:
        raise ValueError(f"Unknown feature groups: {sorted(unknown)}")

    res_emb = np.asarray(resume_embeddings, dtype=np.float32)
    job_emb = np.asarray(job_embeddings, dtype=np.float32)
    if res_emb.shape != job_emb.shape or res_emb.ndim != 2:
        raise ValueError(
            f"Expected matching 2D embedding shapes, got {res_emb.shape} and {job_emb.shape}"
        )
    if len(resume_skills_batch) != res_emb.shape[0] or len(required_skills_batch) != res_emb.shape[0]:
        raise ValueError("Skill batch lengths must match number of embedding rows")

    blocks: list[np.ndarray] = []
    if "resume_emb" in groups:
        blocks.append(res_emb)
    if "job_emb" in groups:
        blocks.append(job_emb)
    if "interaction_emb" in groups:
        abs_diff = np.abs(res_emb - job_emb)
        elem_prod = res_emb * job_emb
        blocks.extend([abs_diff, elem_prod])
    if "skill_sim" in groups:
        cos_sim = cosine_similarity_rows(res_emb, job_emb)
        scalar_rows = np.zeros((res_emb.shape[0], 6), dtype=np.float32)
        for idx, (res_sk, req_sk) in enumerate(zip(resume_skills_batch, required_skills_batch)):
            comp = compare_skills(res_sk, req_sk)
            scalar_rows[idx, 0] = cos_sim[idx]
            scalar_rows[idx, 1] = comp.skill_coverage
            scalar_rows[idx, 2] = comp.skill_jaccard
            scalar_rows[idx, 3] = float(comp.resume_skill_count)
            scalar_rows[idx, 4] = float(comp.required_skill_count)
            scalar_rows[idx, 5] = float(comp.matched_skill_count)
        blocks.append(scalar_rows)

    if not blocks:
        raise ValueError("At least one feature group must be selected")

    return np.hstack(blocks).astype(np.float32)


def score_to_band(score: float) -> str:
    """Convert a 0-100 score to the provisional Low/Medium/High band."""
    if score < 40.0:
        return "Low"
    if score < 70.0:
        return "Medium"
    return "High"
