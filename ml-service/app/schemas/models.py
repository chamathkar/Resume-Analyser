"""Pydantic schemas for FastAPI endpoints."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field, field_validator


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    model_version: str | None = None


class ParseResumeResponse(BaseModel):
    filename: str
    file_type: str
    extracted_text: str
    char_count: int
    page_count: int | None = None
    skills: list[str]
    sections: dict[str, str]
    warnings: list[str] = Field(default_factory=list)


class ExtractJobRequest(BaseModel):
    job_text: str = Field(..., min_length=30, max_length=50000)

    @field_validator("job_text")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        if not value.strip() or len(value.strip()) < 30:
            raise ValueError("Job description must contain at least 30 non-whitespace characters.")
        return value


class ExtractJobResponse(BaseModel):
    job_title: str | None
    required_skills: list[str]
    preferred_skills: list[str]
    experience_requirements: list[str]
    education_requirements: list[str]
    responsibilities: list[str]


class PredictMatchRequest(BaseModel):
    resume_text: str = Field(..., min_length=20, max_length=100000)
    job_text: str = Field(..., min_length=30, max_length=50000)
    resume_skills: list[str] | None = None
    required_skills: list[str] | None = None

    @field_validator("resume_text")
    @classmethod
    def validate_resume_text(cls, value: str) -> str:
        if len(value.strip()) < 20:
            raise ValueError("Resume text must contain at least 20 non-whitespace characters.")
        return value

    @field_validator("job_text")
    @classmethod
    def validate_job_text(cls, value: str) -> str:
        if len(value.strip()) < 30:
            raise ValueError("Job text must contain at least 30 non-whitespace characters.")
        return value


class RelatedSkillMatch(BaseModel):
    required_skill: str
    related_resume_skill: str
    similarity: float


class EvidenceSnippet(BaseModel):
    requirement: str
    resume_evidence: str


class PredictMatchResponse(BaseModel):
    match_score: float
    match_band: str
    score_type: str
    matched_skills: list[str]
    skills_not_identified: list[str]
    related_skills: list[RelatedSkillMatch]
    evidence: list[EvidenceSnippet]
    cosine_similarity: float
    skill_coverage: float
    model_version: str
    limitations_notice: str
    metadata: dict[str, Any] = Field(default_factory=dict)
