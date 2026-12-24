"""FastAPI application entry point for ReadEase AI service."""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.comprehension import router as comprehension_router
from app.api.health import router as health_router
from app.api.intelligence import router as intelligence_router
from app.api.translate import router as translate_router
from app.models.gemini_fallback import gemini_fallback_client, load_dotenv_file
from app.models.intelligence_models import intelligence_model_manager
from app.models.translation_model import translation_model_manager

load_dotenv_file()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load translation and intelligence models once when the service starts."""
    app.state.translation_model = translation_model_manager
    app.state.intelligence_model = intelligence_model_manager
    app.state.gemini_fallback = gemini_fallback_client
    if os.getenv("READEASE_SKIP_MODEL_LOAD") != "1":
        translation_model_manager.load()
        intelligence_model_manager.load()
    yield


app = FastAPI(
    title="ReadEase AI Service",
    description="Local IndicTrans2 translation service for ReadEase reading accessibility platform.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_origin_regex=r"^chrome-extension://[a-z]{32}$",
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(translate_router)
app.include_router(intelligence_router)
app.include_router(comprehension_router)
