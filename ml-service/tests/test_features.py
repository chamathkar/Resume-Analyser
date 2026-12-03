"""Unit tests for shared text cleaning, skill parsing, and feature engineering."""

from __future__ import annotations

import numpy as np
import pytest

from app.feature_engineering.features import (
    ALL_FEATURE_GROUPS,
    build_feature_matrix,
    compare_skills,
    cosine_similarity_rows,
    score_to_band,
)
from app.feature_engineering.text_cleaning import (
    clean_text_for_embedding,
    normalize_text_for_dedup,
    parse_skill_list,
)
from app.parsers.skill_extractor import SkillExtractor, extract_evidence_snippets


def test_normalize_and_clean_text() -> None:
    raw = "  Senior   Python\n\tDeveloper  "
    assert normalize_text_for_dedup(raw) == "senior python developer"
    assert clean_text_for_embedding(raw) == "Senior Python Developer"
    assert normalize_text_for_dedup(None) == ""


def test_parse_skill_list_formats() -> None:
    assert parse_skill_list("['Python', 'SQL', 'python']") == ["python", "sql"]
    assert parse_skill_list('["React", "Node.js", "React"]') == ["react", "node.js"]
    assert parse_skill_list("Docker, AWS; Kubernetes\nDocker") == [
        "docker",
        "aws",
        "kubernetes",
    ]
    assert parse_skill_list("") == []
    assert parse_skill_list(None) == []


def test_compare_skills_metrics() -> None:
    comp = compare_skills(
        resume_skills=["Python", "SQL", "Git"],
        required_skills=["Python", "Docker", "SQL", "AWS"],
    )
    assert comp.matched_skills == ["python", "sql"]
    assert comp.skills_not_identified == ["docker", "aws"]
    assert comp.resume_skill_count == 3
    assert comp.required_skill_count == 4
    assert comp.matched_skill_count == 2
    assert comp.skill_coverage == pytest.approx(0.5)
    assert comp.skill_jaccard == pytest.approx(2 / 5)


def test_build_feature_matrix_shapes_and_values() -> None:
    res_emb = np.ones((2, 384), dtype=np.float32)
    job_emb = np.full((2, 384), 2.0, dtype=np.float32)
    res_emb[1, :] = 0.0  # zero vector edge case

    mat_full = build_feature_matrix(
        resume_embeddings=res_emb,
        job_embeddings=job_emb,
        resume_skills_batch=[["python", "sql"], []],
        required_skills_batch=[["python", "aws"], ["docker"]],
        feature_groups=ALL_FEATURE_GROUPS,
    )
    assert mat_full.shape == (2, 1542)
    assert mat_full.dtype == np.float32

    mat_ablation = build_feature_matrix(
        resume_embeddings=res_emb,
        job_embeddings=job_emb,
        resume_skills_batch=[["python", "sql"], []],
        required_skills_batch=[["python", "aws"], ["docker"]],
        feature_groups=("resume_emb", "skill_sim"),
    )
    assert mat_ablation.shape == (2, 390)

    cos = cosine_similarity_rows(res_emb, job_emb)
    assert cos[0] == pytest.approx(1.0, abs=1e-5)
    assert cos[1] == pytest.approx(0.0, abs=1e-5)


def test_score_to_band() -> None:
    assert score_to_band(0.0) == "Low"
    assert score_to_band(39.99) == "Low"
    assert score_to_band(40.0) == "Medium"
    assert score_to_band(69.99) == "Medium"
    assert score_to_band(70.0) == "High"


def test_skill_extractor_and_evidence() -> None:
    extractor = SkillExtractor(["python", "machine learning", "c++", "sql"])
    text = (
        "Built machine learning pipelines in Python and queried PostgreSQL via SQL. "
        "Optimized C++ inference kernels for low latency."
    )
    found = extractor.extract_skills(text)
    assert set(found) == {"machine learning", "python", "sql", "c++"}

    evidence = extract_evidence_snippets(text, ["machine learning", "c++"])
    assert len(evidence) == 2
    assert evidence[0]["requirement"] == "machine learning"
