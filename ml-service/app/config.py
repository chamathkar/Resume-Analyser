"""Configuration settings for the Python ML FastAPI service."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


SERVICE_ROOT = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Settings:
    model_dir: Path
    service_api_key: str
    max_upload_bytes: int
    min_job_text_chars: int
    log_level: str


def get_settings() -> Settings:
    model_dir_raw = os.getenv("MODEL_DIR", str(SERVICE_ROOT / "models"))
    max_upload_mb = int(os.getenv("MAX_UPLOAD_MB", "5"))
    return Settings(
        model_dir=Path(model_dir_raw),
        service_api_key=os.getenv("SERVICE_API_KEY", "").strip(),
        max_upload_bytes=max_upload_mb * 1024 * 1024,
        min_job_text_chars=int(os.getenv("MIN_JOB_TEXT_CHARS", "30")),
        log_level=os.getenv("LOG_LEVEL", "INFO").upper(),
    )
