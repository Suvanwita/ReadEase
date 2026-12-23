"""FastAPI routes for Intelligent Content Understanding."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.models.intelligence_models import (
    IntelligenceUnavailableError,
    intelligence_model_manager,
)
from app.pipelines.intelligence import (
    explain_selection,
    extract_key_concepts,
    extract_vocabulary,
    simplify_text,
    summarize_text,
)

router = APIRouter(tags=["intelligence"])

SimplificationLevel = Literal["basic", "intermediate", "detailed"]


class UnderstandingResponse(BaseModel):
    """Consistent response envelope for all intelligence endpoints."""

    status: str = "ok"
    task: str
    data: dict[str, Any]


class SimplifyRequest(BaseModel):
    text: str = Field(..., min_length=1, description="English text or paragraphs to simplify.")
    level: SimplificationLevel = Field(
        default="intermediate",
        description="Simplification depth: 'basic', 'intermediate', or 'detailed'.",
    )


class SummarizeRequest(BaseModel):
    text: str = Field(..., min_length=1, description="Extracted article text to summarize.")
    max_length: int = Field(default=130, ge=40, le=300)
    min_length: int = Field(default=30, ge=10, le=120)


class VocabularyRequest(BaseModel):
    text: str = Field(..., min_length=1, description="Text to scan for difficult vocabulary.")
    limit: int = Field(default=8, ge=1, le=25)


class ExplainRequest(BaseModel):
    text: str = Field(..., min_length=1, description="Selected sentence or paragraph to explain.")
    context: str | None = Field(
        default=None,
        description="Optional surrounding article paragraph for contextual explanation.",
    )


class ConceptsRequest(BaseModel):
    text: str = Field(..., min_length=1, description="Article or passage for key concept extraction.")
    limit: int = Field(default=8, ge=1, le=25)


def _get_manager(request: Request):
    return getattr(request.app.state, "intelligence_model", intelligence_model_manager)


def _handle_intelligence_error(exc: Exception) -> HTTPException:
    if isinstance(exc, IntelligenceUnavailableError):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "status": "error",
                "code": "model_unavailable",
                "message": str(exc),
            },
        )
    return HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail={
            "status": "error",
            "code": "invalid_request",
            "message": str(exc),
        },
    )


@router.post("/simplify", response_model=UnderstandingResponse)
def simplify(payload: SimplifyRequest, request: Request) -> UnderstandingResponse:
    """Rewrite complicated English sentences at basic, intermediate, or detailed level."""
    try:
        result = simplify_text(
            text=payload.text,
            level=payload.level,
            manager=_get_manager(request),
        )
    except (IntelligenceUnavailableError, ValueError) as exc:
        raise _handle_intelligence_error(exc) from exc

    return UnderstandingResponse(task="simplify", data=result)


@router.post("/summarize", response_model=UnderstandingResponse)
def summarize(payload: SummarizeRequest, request: Request) -> UnderstandingResponse:
    """Generate a concise summary of the extracted article text."""
    try:
        result = summarize_text(
            text=payload.text,
            manager=_get_manager(request),
            max_length=payload.max_length,
            min_length=payload.min_length,
        )
    except (IntelligenceUnavailableError, ValueError) as exc:
        raise _handle_intelligence_error(exc) from exc

    return UnderstandingResponse(task="summarize", data=result)


@router.post("/vocabulary", response_model=UnderstandingResponse)
def vocabulary(payload: VocabularyRequest, request: Request) -> UnderstandingResponse:
    """Identify difficult words and return definitions with sentence context."""
    try:
        result = extract_vocabulary(
            text=payload.text,
            manager=_get_manager(request),
            limit=payload.limit,
        )
    except (IntelligenceUnavailableError, ValueError) as exc:
        raise _handle_intelligence_error(exc) from exc

    return UnderstandingResponse(task="vocabulary", data=result)


@router.post("/explain", response_model=UnderstandingResponse)
def explain(payload: ExplainRequest, request: Request) -> UnderstandingResponse:
    """Explain a selected sentence or paragraph using surrounding context when available."""
    try:
        result = explain_selection(
            text=payload.text,
            context=payload.context,
            manager=_get_manager(request),
        )
    except (IntelligenceUnavailableError, ValueError) as exc:
        raise _handle_intelligence_error(exc) from exc

    return UnderstandingResponse(task="explain", data=result)


@router.post("/concepts", response_model=UnderstandingResponse)
def concepts(payload: ConceptsRequest, request: Request) -> UnderstandingResponse:
    """Extract key terms and concepts with short explanations."""
    try:
        result = extract_key_concepts(
            text=payload.text,
            manager=_get_manager(request),
            limit=payload.limit,
        )
    except (IntelligenceUnavailableError, ValueError) as exc:
        raise _handle_intelligence_error(exc) from exc

    return UnderstandingResponse(task="concepts", data=result)
