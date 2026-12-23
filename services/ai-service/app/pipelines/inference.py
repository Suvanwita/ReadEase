"""Batch translation inference pipeline."""

from __future__ import annotations

from dataclasses import dataclass

from app.models.translation_model import TranslationModelManager
from app.pipelines.postprocessing import reconstruct_segments
from app.pipelines.preprocessing import (
    DEFAULT_MAX_CHARS,
    SOURCE_LANGUAGE,
    SUPPORTED_TARGETS,
    prepare_segments,
)

DEFAULT_BATCH_SIZE = 8


@dataclass(frozen=True)
class TranslationResult:
    """Mapped translation output preserving original segments."""

    original_segments: list[str]
    translated_segments: list[str]
    source_language: str
    target_language: str
    total_sentences: int


def run_translation_pipeline(
    segments: list[str],
    target_language: str,
    model_manager: TranslationModelManager,
    batch_size: int = DEFAULT_BATCH_SIZE,
    max_chars: int = DEFAULT_MAX_CHARS,
) -> TranslationResult:
    """
    Preprocess, segment, batch-translate, and reconstruct English text segments
    into Hindi (`hin_Deva`) or Bengali (`ben_Beng`).
    """
    if target_language not in SUPPORTED_TARGETS:
        raise ValueError(
            f"Unsupported target language '{target_language}'. "
            f"Supported target languages: {', '.join(SUPPORTED_TARGETS)}."
        )

    if batch_size < 1:
        raise ValueError("batch_size must be at least 1.")

    prepared_segments, flat_sentences = prepare_segments(segments, max_chars=max_chars)
    translated_flat: list[str] = []

    for start in range(0, len(flat_sentences), batch_size):
        batch = flat_sentences[start : start + batch_size]
        translated_batch = model_manager.translate_batch(
            batch,
            target_language=target_language,
            source_language=SOURCE_LANGUAGE,
        )
        if len(translated_batch) != len(batch):
            raise RuntimeError(
                f"Model returned {len(translated_batch)} translations for a batch of {len(batch)} sentences."
            )
        translated_flat.extend(translated_batch)

    reconstructed = reconstruct_segments(prepared_segments, translated_flat)

    return TranslationResult(
        original_segments=list(segments),
        translated_segments=reconstructed,
        source_language=SOURCE_LANGUAGE,
        target_language=target_language,
        total_sentences=len(flat_sentences),
    )
