"""Translation API routes for ReadEase AI service."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field, model_validator

from app.models.translation_model import ModelUnavailableError, translation_model_manager
from app.pipelines.inference import DEFAULT_BATCH_SIZE, run_translation_pipeline
from app.pipelines.preprocessing import SOURCE_LANGUAGE

router = APIRouter(tags=["translation"])

TargetLanguage = Literal["hin_Deva", "ben_Beng"]


class TranslateRequest(BaseModel):
    """Accepts either a single text string or an array of text segments."""

    text: str | None = Field(
        default=None,
        description="Single English text block (may contain multiple sentences and paragraphs).",
    )
    segments: list[str] | None = Field(
        default=None,
        description="Ordered list of English text segments to translate.",
    )
    target_language: TargetLanguage = Field(
        ...,
        description="Target IndicTrans2 language code: 'hin_Deva' (Hindi) or 'ben_Beng' (Bengali).",
    )
    batch_size: int = Field(
        default=DEFAULT_BATCH_SIZE,
        ge=1,
        le=32,
        description="Number of sentences processed per model batch.",
    )

    @model_validator(mode="after")
    def validate_input_present(self) -> "TranslateRequest":
        has_text = self.text is not None and bool(self.text.strip())
        has_segments = self.segments is not None and len(self.segments) > 0

        if has_text and has_segments:
            raise ValueError("Provide either 'text' or 'segments', not both.")
        if not has_text and not has_segments:
            raise ValueError("Provide non-empty 'text' or at least one item in 'segments'.")
        return self


class TranslateResponse(BaseModel):
    """Structured translation result mapped back to input segments."""

    status: str = "ok"
    source_language: str = SOURCE_LANGUAGE
    target_language: TargetLanguage
    original_segments: list[str]
    translated_segments: list[str]
    total_sentences: int


@router.post("/translate", response_model=TranslateResponse)
def translate(payload: TranslateRequest, request: Request) -> TranslateResponse:
    """Translate English text or segments to Hindi (`hin_Deva`) or Bengali (`ben_Beng`)."""
    manager = getattr(request.app.state, "translation_model", translation_model_manager)

    input_segments = payload.segments if payload.segments is not None else [payload.text or ""]

    try:
        result = run_translation_pipeline(
            segments=input_segments,
            target_language=payload.target_language,
            model_manager=manager,
            batch_size=payload.batch_size,
        )
    except ModelUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "status": "error",
                "code": "model_unavailable",
                "message": str(exc),
            },
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "status": "error",
                "code": "invalid_request",
                "message": str(exc),
            },
        ) from exc

    return TranslateResponse(
        status="ok",
        source_language=result.source_language,
        target_language=result.target_language,
        original_segments=result.original_segments,
        translated_segments=result.translated_segments,
        total_sentences=result.total_sentences,
    )
