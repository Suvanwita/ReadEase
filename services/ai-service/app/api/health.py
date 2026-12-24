"""Health check endpoint reporting service and IndicTrans2 model availability."""

from fastapi import APIRouter, Request

from app.models.gemini_fallback import gemini_fallback_client
from app.models.intelligence_models import intelligence_model_manager
from app.models.translation_model import translation_model_manager

router = APIRouter(tags=["health"])

SUPPORTED_LANGUAGES = [
    {"code": "eng_Latn", "label": "English"},
    {"code": "hin_Deva", "label": "Hindi"},
    {"code": "ben_Beng", "label": "Bengali"},
]

SUPPORTED_PAIRS = [
    {"source": "eng_Latn", "target": "hin_Deva"},
    {"source": "eng_Latn", "target": "ben_Beng"},
]


@router.get("/health")
def health_check(request: Request) -> dict:
    """Return service health status, supported pairs, and model availability."""
    manager = getattr(request.app.state, "translation_model", translation_model_manager)
    intel_manager = getattr(request.app.state, "intelligence_model", intelligence_model_manager)
    gemini_client = getattr(request.app.state, "gemini_fallback", gemini_fallback_client)
    model_status = manager.status()

    return {
        "status": "ok",
        "service": "readease-ai-service",
        "version": "0.1.0",
        "supported_languages": SUPPORTED_LANGUAGES,
        "supported_pairs": SUPPORTED_PAIRS,
        "model": model_status,
        "intelligence": intel_manager.status(),
        "gemini_fallback": gemini_client.status(),
    }
