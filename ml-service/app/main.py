"""FastAPI application entrypoint with one-time model loading at startup."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.routes import router
from app.config import get_settings
from app.inference.predictor import ResumeMatchPredictor


def create_app() -> FastAPI:
    settings = get_settings()
    logging.basicConfig(
        level=getattr(logging, settings.log_level, logging.INFO),
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )
    logger = logging.getLogger("ml_service.main")

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = settings
        if not settings.service_api_key:
            logger.warning("SERVICE_API_KEY is not set; protected endpoints allow unauthenticated local requests.")
        logger.info("Loading ML predictor from %s...", settings.model_dir)
        app.state.predictor = ResumeMatchPredictor.from_model_dir(settings.model_dir)
        logger.info("Loaded model_version=%s", app.state.predictor.model_version)
        yield
        app.state.predictor = None

    app = FastAPI(
        title="Resume Intelligence ML Service",
        version="1.0.0",
        description="PDF/DOCX parsing, job requirement extraction, and XGBoost match scoring.",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.include_router(router)
    return app


app = create_app()
