"""Integration tests for ResumeMatchPredictor using the frozen model artifact."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.inference.predictor import ResumeMatchPredictor


MODEL_DIR = Path(__file__).resolve().parent.parent / "models"


@pytest.fixture(scope="module")
def predictor() -> ResumeMatchPredictor:
    if not (MODEL_DIR / "model_metadata.json").exists():
        pytest.skip("Frozen model artifact not yet generated")
    return ResumeMatchPredictor.from_model_dir(MODEL_DIR)


def test_predict_unseen_resume_and_job(predictor: ResumeMatchPredictor) -> None:
    resume_text = (
        "Backend Software Engineer with 4 years of experience building REST APIs with "
        "Python, FastAPI, PostgreSQL, and Docker. Deployed microservices on AWS and "
        "wrote automated pytest suites."
    )
    job_text = (
        "Senior Python Backend Engineer\n"
        "Requirements: Python, FastAPI, Docker, AWS, Kubernetes, SQL."
    )

    result = predictor.predict(resume_text=resume_text, job_text=job_text)
    payload = result.to_dict()

    assert 0.0 <= payload["match_score"] <= 100.0
    assert payload["match_band"] in {"Low", "Medium", "High"}
    assert payload["score_type"] == "estimated_resume_job_match"
    assert "python" in payload["matched_skills"]
    assert "docker" in payload["matched_skills"]
    assert "kubernetes" in payload["skills_not_identified"]
    assert payload["model_version"] == "resume-match-v1"
    assert len(payload["evidence"]) >= 1


def test_predict_rejects_empty_inputs(predictor: ResumeMatchPredictor) -> None:
    with pytest.raises(ValueError):
        predictor.predict(resume_text="   ", job_text="Python developer")
    with pytest.raises(ValueError):
        predictor.predict(resume_text="Python developer", job_text="")
