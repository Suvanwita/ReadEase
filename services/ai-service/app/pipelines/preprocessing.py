"""English text preprocessing and segmentation utilities for IndicTrans2."""

from __future__ import annotations

import re
from dataclasses import dataclass

SOURCE_LANGUAGE = "eng_Latn"
SUPPORTED_TARGETS = ("hin_Deva", "ben_Beng")

# Common abbreviations that should not trigger sentence splits.
_ABBREVIATIONS = (
    "Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Sr.", "Jr.",
    "St.", "Ave.", "vs.", "etc.", "e.g.", "i.e.", "U.S.", "U.K.",
)

_PARAGRAPH_SPLIT_RE = re.compile(r"\r?\n\s*\r?\n+")
_WHITESPACE_RE = re.compile(r"[ \t\f\v]+")
_SENTENCE_BOUNDARY_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(\[])")

# Conservative default chunk length to avoid exceeding IndicTrans2's 256-token window on CPU.
DEFAULT_MAX_CHARS = 350


@dataclass(frozen=True)
class PreparedSegment:
    """Tracks how a single input segment splits into paragraphs and sentences."""

    original: str
    sentences: list[str]
    paragraph_sentence_counts: list[int]


def normalize_english_text(text: str) -> str:
    """Normalize whitespace and smart punctuation without altering meaning."""
    if not text:
        return ""

    replacements = {
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2013": "-",
        "\u2014": " - ",
        "\u00a0": " ",
    }
    cleaned = text
    for old, new in replacements.items():
        cleaned = cleaned.replace(old, new)

    cleaned = _WHITESPACE_RE.sub(" ", cleaned)
    return cleaned.strip()


def split_into_paragraphs(text: str) -> list[str]:
    """Split text into paragraphs while preserving non-empty paragraph boundaries."""
    if not text or not text.strip():
        return []
    parts = _PARAGRAPH_SPLIT_RE.split(text.strip())
    return [normalize_english_text(p.replace("\n", " ")) for p in parts if p.strip()]


def _protect_abbreviations(text: str) -> str:
    protected = text
    for abbr in _ABBREVIATIONS:
        placeholder = abbr.replace(".", "<DOT>")
        protected = re.sub(
            rf"\b{re.escape(abbr)}",
            placeholder,
            protected,
            flags=re.IGNORECASE,
        )
    return protected


def _restore_abbreviations(text: str) -> str:
    return text.replace("<DOT>", ".")


def split_into_sentences(text: str, max_chars: int = DEFAULT_MAX_CHARS) -> list[str]:
    """Split English text into sentences, chunking overly long sentences safely."""
    normalized = normalize_english_text(text)
    if not normalized:
        return []

    protected = _protect_abbreviations(normalized)
    raw_sentences = _SENTENCE_BOUNDARY_RE.split(protected)
    sentences: list[str] = []

    for raw in raw_sentences:
        sent = _restore_abbreviations(raw).strip()
        if not sent:
            continue
        if len(sent) <= max_chars:
            sentences.append(sent)
        else:
            sentences.extend(_chunk_long_sentence(sent, max_chars))

    return sentences


def _chunk_long_sentence(sentence: str, max_chars: int) -> list[str]:
    """Break a very long sentence at clause or word boundaries."""
    chunks: list[str] = []
    remaining = sentence.strip()

    while len(remaining) > max_chars:
        window = remaining[:max_chars]
        split_at = max(window.rfind("; "), window.rfind(", "), window.rfind(" "))
        if split_at <= 0:
            split_at = max_chars
        chunk = remaining[:split_at].strip()
        if chunk:
            chunks.append(chunk)
        remaining = remaining[split_at:].strip()

    if remaining:
        chunks.append(remaining)

    return chunks


def prepare_segments(
    segments: list[str],
    max_chars: int = DEFAULT_MAX_CHARS,
) -> tuple[list[PreparedSegment], list[str]]:
    """
    Prepare input segments for batched IndicTrans2 translation.

    Returns:
        (prepared_segments, flat_sentences)
        where flat_sentences is the exact ordered batch sent to the model.
    """
    prepared: list[PreparedSegment] = []
    flat_sentences: list[str] = []

    for segment in segments:
        paragraphs = split_into_paragraphs(segment)
        seg_sentences: list[str] = []
        para_counts: list[int] = []

        for paragraph in paragraphs:
            sents = split_into_sentences(paragraph, max_chars=max_chars)
            if not sents:
                continue
            seg_sentences.extend(sents)
            para_counts.append(len(sents))

        prepared.append(
            PreparedSegment(
                original=segment,
                sentences=seg_sentences,
                paragraph_sentence_counts=para_counts,
            )
        )
        flat_sentences.extend(seg_sentences)

    return prepared, flat_sentences


def format_indictrans2_inputs(
    sentences: list[str],
    target_language: str,
    source_language: str = SOURCE_LANGUAGE,
) -> list[str]:
    """Format sentences with IndicTrans2 source/target language tags."""
    return [f"{source_language} {target_language} {sentence}" for sentence in sentences]
