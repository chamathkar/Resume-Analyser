"""Unit and integration tests for FastAPI endpoints and document/job parsers."""

from __future__ import annotations

import io
from pathlib import Path

import pymupdf
import pytest
from docx import Document
from fastapi.testclient import TestClient

from app.main import create_app


MODEL_DIR = Path(__file__).resolve().parent.parent / "models"


def _make_pdf_bytes(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def _make_docx_bytes(lines: list[str]) -> bytes:
    doc = Document()
    for line in lines:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    if not (MODEL_DIR / "model_metadata.json").exists():
        pytest.skip("Frozen model artifact not yet generated")
    app = create_app()
    with TestClient(app) as tc:
        yield tc


def test_health_endpoint(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["model_loaded"] is True
    assert data["model_version"] == "resume-match-v1"


def test_parse_resume_pdf_and_docx(client: TestClient) -> None:
    pdf_bytes = _make_pdf_bytes(
        "Summary\nBackend engineer skilled in Python and FastAPI.\n"
        "Skills\nPython, FastAPI, Docker, SQL"
    )
    resp_pdf = client.post(
        "/parse-resume",
        files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
    )
    assert resp_pdf.status_code == 200
    body_pdf = resp_pdf.json()
    assert body_pdf["file_type"] == "pdf"
    assert body_pdf["page_count"] == 1
    assert "python" in body_pdf["skills"]
    assert "skills" in body_pdf["sections"]

    docx_bytes = _make_docx_bytes(
        [
            "Experience",
            "Built web APIs using Node.js, Express, and MongoDB.",
            "Skills",
            "Node.js, Express, MongoDB, React",
        ]
    )
    resp_docx = client.post(
        "/parse-resume",
        files={
            "file": (
                "resume.docx",
                docx_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert resp_docx.status_code == 200
    body_docx = resp_docx.json()
    assert body_docx["file_type"] == "docx"
    assert "mongodb" in body_docx["skills"]
    assert "experience" in body_docx["sections"]


def test_parse_resume_rejects_bad_files(client: TestClient) -> None:
    # Empty file
    resp_empty = client.post(
        "/parse-resume",
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert resp_empty.status_code == 400

    # Spoofed extension (.pdf containing plain text)
    resp_spoof = client.post(
        "/parse-resume",
        files={"file": ("fake.pdf", b"not really a pdf document", "application/pdf")},
    )
    assert resp_spoof.status_code == 400

    # Unsupported extension
    resp_txt = client.post(
        "/parse-resume",
        files={"file": ("notes.txt", b"plain text resume", "text/plain")},
    )
    assert resp_txt.status_code == 415

    # Scanned/blank PDF (no selectable text)
    blank_pdf = _make_pdf_bytes("")
    resp_blank = client.post(
        "/parse-resume",
        files={"file": ("scanned.pdf", blank_pdf, "application/pdf")},
    )
    assert resp_blank.status_code == 422


def test_extract_job_distinguishes_required_and_preferred(client: TestClient) -> None:
    job_text = (
        "Junior Full Stack Developer\n"
        "Responsibilities:\n"
        "- Build web services and React dashboards.\n"
        "Required:\n"
        "- 2+ years of experience with Python, React, and SQL.\n"
        "- Bachelor's degree in Computer Science.\n"
        "Preferred:\n"
        "- Experience with Docker and Kubernetes.\n"
    )
    resp = client.post("/extract-job", json={"job_text": job_text})
    assert resp.status_code == 200
    data = resp.json()
    assert data["job_title"] == "Junior Full Stack Developer"
    assert "python" in data["required_skills"]
    assert "react" in data["required_skills"]
    assert "docker" in data["preferred_skills"]
    assert "docker" not in data["required_skills"]
    assert len(data["experience_requirements"]) >= 1
    assert len(data["education_requirements"]) >= 1


def test_predict_match_endpoint(client: TestClient) -> None:
    resp = client.post(
        "/predict-match",
        json={
            "resume_text": (
                "Full Stack Developer experienced with React, Node.js, Python, and SQL. "
                "Built production REST APIs and analytics dashboards."
            ),
            "job_text": (
                "Backend Python Developer\n"
                "Required:\n"
                "- Python, SQL, FastAPI, Docker\n"
                "Preferred:\n"
                "- Kubernetes"
            ),
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert 0.0 <= data["match_score"] <= 100.0
    assert data["score_type"] == "estimated_resume_job_match"
    assert "python" in data["matched_skills"]
    assert "docker" in data["skills_not_identified"]
    assert data["model_version"] == "resume-match-v1"


def test_service_api_key_enforcement(monkeypatch: pytest.MonkeyPatch) -> None:
    if not (MODEL_DIR / "model_metadata.json").exists():
        pytest.skip("Frozen model artifact not yet generated")
    monkeypatch.setenv("SERVICE_API_KEY", "super-secret-key")
    app = create_app()
    with TestClient(app) as secured_client:
        # Health stays public
        assert secured_client.get("/health").status_code == 200

        payload = {"job_text": "Senior Python Developer with SQL and FastAPI experience."}
        # Missing key -> 401
        assert secured_client.post("/extract-job", json=payload).status_code == 401
        # Wrong key -> 401
        assert (
            secured_client.post(
                "/extract-job",
                json=payload,
                headers={"X-Service-API-Key": "wrong"},
            ).status_code
            == 401
        )
        # Valid key -> 200
        assert (
            secured_client.post(
                "/extract-job",
                json=payload,
                headers={"X-Service-API-Key": "super-secret-key"},
            ).status_code
            == 200
        )
