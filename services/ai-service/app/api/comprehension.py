"""FastAPI routes for Comprehension Support."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.models.intelligence_models import (
    IntelligenceUnavailableError,
    intelligence_model_manager,
)
from app.pipelines.comprehension import (
    evaluate_comprehension_answer,
    generate_comprehension_exercises,
)

router = APIRouter(prefix="/comprehension", tags=["comprehension"])


class ComprehensionResponse(BaseModel):
    status: str = "ok"
    task: str
    data: dict[str, Any]


class GenerateQuestionsRequest(BaseModel):
    text: str = Field(..., min_length=1, description="Extracted article text.")
    num_mcq: int = Field(default=2, ge=0, le=5)
    num_short: int = Field(default=2, ge=0, le=5)


class EvaluateAnswerRequest(BaseModel):
    question: str = Field(..., min_length=1)
    user_answer: str = Field(..., min_length=1)
    expected_answer: str = Field(..., min_length=1)
    source_sentence: str = Field(..., min_length=1)
    question_type: Literal["mcq", "short"] = "short"


def _get_manager(request: Request):
    return getattr(request.app.state, "intelligence_model", intelligence_model_manager)


@router.post("/generate", response_model=ComprehensionResponse)
def generate_questions(
    payload: GenerateQuestionsRequest,
    request: Request,
) -> ComprehensionResponse:
    """Generate grounded multiple-choice and short-answer questions from article text."""
    try:
        result = generate_comprehension_exercises(
            text=payload.text,
            manager=_get_manager(request),
            num_mcq=payload.num_mcq,
            num_short=payload.num_short,
        )
    except IntelligenceUnavailableError as exc:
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

    return ComprehensionResponse(task="comprehension_generate", data=result)


@router.post("/evaluate", response_model=ComprehensionResponse)
def evaluate_answer(payload: EvaluateAnswerRequest) -> ComprehensionResponse:
    """Evaluate a user's MCQ or short-answer response against source article content."""
    try:
        result = evaluate_comprehension_answer(
            question=payload.question,
            user_answer=payload.user_answer,
            expected_answer=payload.expected_answer,
            source_sentence=payload.source_sentence,
            question_type=payload.question_type,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "status": "error",
                "code": "invalid_request",
                "message": str(exc),
            },
        ) from exc

    return ComprehensionResponse(task="comprehension_evaluate", data=result)
