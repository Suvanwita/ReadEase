from fastapi import APIRouter

router = APIRouter(tags=["health"])

SUPPORTED_LANGUAGES = [
    {"code": "eng_Latn", "label": "English"},
    {"code": "hin_Deva", "label": "Hindi"},
    {"code": "ben_Beng", "label": "Bengali"},
]


@router.get("/health")
def health_check() -> dict:
    """Return service health status and supported language codes."""
    return {
        "status": "ok",
        "service": "readease-ai-service",
        "version": "0.1.0",
        "supported_languages": SUPPORTED_LANGUAGES,
    }
