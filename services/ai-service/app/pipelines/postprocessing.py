"""Postprocessing utilities to reconstruct translated segments and paragraphs."""

from __future__ import annotations

import re

from app.pipelines.preprocessing import PreparedSegment

_MULTI_SPACE_RE = re.compile(r"[ \t]+")
_SPACE_BEFORE_PUNCT_RE = re.compile(r"\s+([,.;:!?।])")


def clean_translated_sentence(text: str) -> str:
    """Clean minor spacing artifacts from generated Indic sentences."""
    if not text:
        return ""
    cleaned = _MULTI_SPACE_RE.sub(" ", text).strip()
    cleaned = _SPACE_BEFORE_PUNCT_RE.sub(r"\1", cleaned)
    return cleaned


def reconstruct_segments(
    prepared_segments: list[PreparedSegment],
    translated_sentences: list[str],
) -> list[str]:
    """
    Reassemble flat translated sentences back into original segment order,
    preserving paragraph boundaries (`\\n\\n`).
    """
    results: list[str] = []
    cursor = 0

    for prepared in prepared_segments:
        if not prepared.sentences:
            results.append("")
            continue

        paragraphs: list[str] = []
        for sentence_count in prepared.paragraph_sentence_counts:
            slice_items = translated_sentences[cursor : cursor + sentence_count]
            cursor += sentence_count
            cleaned_sents = [clean_translated_sentence(s) for s in slice_items if s.strip()]
            if cleaned_sents:
                paragraphs.append(" ".join(cleaned_sents))

        results.append("\n\n".join(paragraphs))

    return results
