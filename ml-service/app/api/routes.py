"""FastAPI endpoints for health checks, resume parsing, job extraction, and match scoring."""

from __future__ import annotations

import hmac
import logging

from fastapi import APIRouter, Depends, File, Header, HTTPException, Request, UploadFile, status

from app.config import Settings
from app.inference.predictor import ResumeMatchPredictor
from app.parsers.document_parser import DocumentParseError, parse_resume_bytes
from app.parsers.job_parser import extract_job_requirements
from app.schemas.models import (
    ExtractJobRequest,
    ExtractJobResponse,
    HealthResponse,
    ParseResumeResponse,
    PredictMatchRequest,
    PredictMatchResponse,
)


logger = logging.getLogger("ml_service.api")
router = APIRouter()


def get_settings_dep(request: Request) -> Settings:
    return request.app.state.settings


def get_predictor_dep(request: Request) -> ResumeMatchPredictor:
    predictor = getattr(request.app.state, "predictor", None)
    if predictor is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ML model is not loaded.",
        )
    return predictor


def verify_service_api_key(
    settings: Settings = Depends(get_settings_dep),
    x_service_api_key: str | None = Header(default=None, alias="X-Service-API-Key"),
) -> None:
    """Enforce shared-secret authentication when SERVICE_API_KEY is configured."""
    expected = settings.service_api_key
    if not expected:
        return
    if not x_service_api_key or not hmac.compare_digest(x_service_api_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing service API key.",
        )


@router.get("/health", response_model=HealthResponse, tags=["system"])
def health_check(request: Request) -> HealthResponse:
    predictor = getattr(request.app.state, "predictor", None)
    return HealthResponse(
        status="ok" if predictor is not None else "degraded",
        model_loaded=predictor is not None,
        model_version=predictor.model_version if predictor is not None else None,
    )


@router.post(
    "/parse-resume",
    response_model=ParseResumeResponse,
    dependencies=[Depends(verify_service_api_key)],
    tags=["parsing"],
)
async def parse_resume_endpoint(
    file: UploadFile = File(...),
    settings: Settings = Depends(get_settings_dep),
    predictor: ResumeMatchPredictor = Depends(get_predictor_dep),
) -> ParseResumeResponse:
    filename = file.filename or "resume"
    payload = await file.read()

    try:
        parsed = parse_resume_bytes(
            filename=filename,
            payload=payload,
            max_bytes=settings.max_upload_bytes,
        )
    except DocumentParseError as exc:
        logger.warning("Resume parse rejected (%s): %s", exc.status_code, str(exc))
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    skills = (
        predictor.skill_extractor.extract_skills(parsed.extracted_text)
        if predictor.skill_extractor
        else []
    )
    logger.info(
        "Parsed resume type=%s chars=%d skills=%d",
        parsed.file_type,
        len(parsed.extracted_text),
        len(skills),
    )

    return ParseResumeResponse(
        filename=filename,
        file_type=parsed.file_type,
        extracted_text=parsed.extracted_text,
        char_count=len(parsed.extracted_text),
        page_count=parsed.page_count,
        skills=skills,
        sections=parsed.sections,
        warnings=parsed.warnings,
    )


@router.post(
    "/extract-job",
    response_model=ExtractJobResponse,
    dependencies=[Depends(verify_service_api_key)],
    tags=["parsing"],
)
def extract_job_endpoint(
    body: ExtractJobRequest,
    predictor: ResumeMatchPredictor = Depends(get_predictor_dep),
) -> ExtractJobResponse:
    extracted = extract_job_requirements(body.job_text, predictor.skill_extractor)
    logger.info(
        "Extracted job title_present=%s required_skills=%d preferred_skills=%d",
        extracted.job_title is not None,
        len(extracted.required_skills),
        len(extracted.preferred_skills),
    )
    return ExtractJobResponse(
        job_title=extracted.job_title,
        required_skills=extracted.required_skills,
        preferred_skills=extracted.preferred_skills,
        experience_requirements=extracted.experience_requirements,
        education_requirements=extracted.education_requirements,
        responsibilities=extracted.responsibilities,
    )


@router.post(
    "/predict-match",
    response_model=PredictMatchResponse,
    dependencies=[Depends(verify_service_api_key)],
    tags=["inference"],
)
def predict_match_endpoint(
    body: PredictMatchRequest,
    predictor: ResumeMatchPredictor = Depends(get_predictor_dep),
) -> PredictMatchResponse:
    req_skills = body.required_skills
    preferred_skills: list[str] = []
    job_title: str | None = None

    if req_skills is None:
        extracted_job = extract_job_requirements(body.job_text, predictor.skill_extractor)
        req_skills = extracted_job.required_skills
        preferred_skills = extracted_job.preferred_skills
        job_title = extracted_job.job_title

    try:
        prediction = predictor.predict(
            resume_text=body.resume_text,
            job_text=body.job_text,
            resume_skills=body.resume_skills,
            required_skills=req_skills,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    logger.info(
        "Predicted match score=%.2f matched=%d missing=%d model=%s",
        prediction.match_score,
        len(prediction.matched_skills),
        len(prediction.skills_not_identified),
        prediction.model_version,
    )

    payload = prediction.to_dict()
    payload["metadata"] = {
        "job_title": job_title,
        "preferred_skills": preferred_skills,
    }
    return PredictMatchResponse(**payload)
