"""Real NLP and model-backed pipelines for ReadEase Intelligent Content Understanding."""

from __future__ import annotations

import re
from collections import Counter
from typing import Any

from app.models.intelligence_models import (
    IntelligenceModelManager,
    IntelligenceUnavailableError,
)
from app.pipelines.preprocessing import (
    normalize_english_text,
    split_into_paragraphs,
    split_into_sentences,
)

# Common high-frequency English stopwords for NLP filtering when spaCy is unavailable.
_STOPWORDS = frozenset(
    {
        "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
        "been", "being", "have", "has", "had", "does", "did", "will", "would", "could",
        "should", "may", "might", "must", "shall", "can", "into", "onto", "upon", "over",
        "under", "between", "through", "during", "before", "after", "above", "below",
        "about", "against", "because", "while", "where", "when", "what", "which", "who",
        "whom", "whose", "their", "there", "these", "those", "they", "them", "then",
        "than", "also", "more", "most", "some", "many", "much", "such", "only", "very",
        "just", "both", "each", "other", "another", "same", "even", "still", "well",
        "back", "here", "make", "made", "take", "took", "give", "gave", "used", "using",
        "like", "time", "year", "years", "people", "first", "last", "long", "good", "new",
    }
)

_NUMBER_UNIT_RE = re.compile(
    r"(?<!\w)-?\d+(?:[.,]\d+)?(?:\s?(?:%|°[CFK]|kg|g|mg|µg|km|m|cm|mm|nm|µm|ms|s|Hz|kHz|MHz|GHz|GB|MB|KB|TB|W|kW|MW|mW|V|mV|A|mA|mol|L|mL|ppm|dB|bps|kbps|Mbps|Gbps))?(?!\w)"
)
_WORD_RE = re.compile(r"\b[A-Za-z][A-Za-z\-]{2,}\b")

_LEVEL_INSTRUCTIONS = {
    "basic": (
        "Rewrite the following text in very simple, short sentences for a beginner reader. "
        "Keep every fact, number, measurement, and technical term accurate. "
        "Text: {text}"
    ),
    "intermediate": (
        "Simplify the following text into clear, easy-to-read English while preserving all "
        "technical terms, numbers, measurements, and important qualifications. "
        "Text: {text}"
    ),
    "detailed": (
        "Rewrite the following text clearly with plain explanations so it is easy to understand "
        "without losing any detail, technical term, number, measurement, or nuance. "
        "Text: {text}"
    ),
}


def extract_numbers_and_measurements(text: str) -> list[str]:
    """Extract numeric values and measurements to verify meaning preservation."""
    matches = _NUMBER_UNIT_RE.findall(text or "")
    seen: set[str] = set()
    ordered: list[str] = []
    for match in matches:
        key = match.strip().lower()
        if key not in seen:
            seen.add(key)
            ordered.append(match.strip())
    return ordered


def _count_syllables(word: str) -> int:
    word = word.lower().strip()
    if len(word) <= 3:
        return 1
    word = re.sub(r"(?:[^laeiouy]es|ed|[^laeiouy]e)$", "", word)
    word = re.sub(r"^y", "", word)
    groups = re.findall(r"[aeiouy]{1,2}", word)
    return max(1, len(groups))


def _lookup_wordnet_definition(word: str, wordnet_available: bool) -> tuple[str | None, str | None]:
    """Return (part_of_speech, definition) from NLTK WordNet if available."""
    if not wordnet_available:
        return None, None
    try:
        from nltk.corpus import wordnet as wn

        synsets = wn.synsets(word.lower())
        if not synsets:
            return None, None
        pos_map = {"n": "noun", "v": "verb", "a": "adjective", "s": "adjective", "r": "adverb"}
        primary = synsets[0]
        return pos_map.get(primary.pos(), primary.pos()), primary.definition()
    except Exception:  # noqa: BLE001
        return None, None


def simplify_text(
    text: str,
    level: str,
    manager: IntelligenceModelManager,
    max_chunk_chars: int = 450,
) -> dict[str, Any]:
    """Simplify English text at `basic`, `intermediate`, or `detailed` level."""
    if level not in _LEVEL_INSTRUCTIONS:
        raise ValueError("level must be one of: basic, intermediate, detailed.")

    paragraphs = split_into_paragraphs(text)
    if not paragraphs:
        raise ValueError("Input text must not be empty.")

    simplified_paragraphs: list[str] = []
    template = _LEVEL_INSTRUCTIONS[level]

    for paragraph in paragraphs:
        sentences = split_into_sentences(paragraph, max_chars=max_chunk_chars)
        chunk_buffer = ""
        chunks: list[str] = []
        for sent in sentences:
            if chunk_buffer and len(chunk_buffer) + len(sent) + 1 > max_chunk_chars:
                chunks.append(chunk_buffer)
                chunk_buffer = sent
            else:
                chunk_buffer = f"{chunk_buffer} {sent}".strip()
        if chunk_buffer:
            chunks.append(chunk_buffer)

        out_chunks = [
            manager.generate_text(template.format(text=chunk), max_new_tokens=220)
            for chunk in chunks
        ]
        simplified_paragraphs.append(" ".join(c for c in out_chunks if c))

    simplified = "\n\n".join(simplified_paragraphs)
    source_facts = extract_numbers_and_measurements(text)
    simplified_lower = simplified.lower()
    preserved_facts = [fact for fact in source_facts if fact.lower() in simplified_lower]
    missing_facts = [fact for fact in source_facts if fact.lower() not in simplified_lower]

    return {
        "level": level,
        "original": text.strip(),
        "simplified": simplified,
        "preserved_facts": preserved_facts,
        "missing_facts": missing_facts,
    }


def summarize_text(
    text: str,
    manager: IntelligenceModelManager,
    max_length: int = 130,
    min_length: int = 30,
    max_chunk_chars: int = 2400,
) -> dict[str, Any]:
    """Generate a concise summary, chunking long articles before combining."""
    cleaned = "\n\n".join(split_into_paragraphs(text))
    if not cleaned:
        raise ValueError("Input text must not be empty.")

    if len(cleaned) <= max_chunk_chars:
        summary = manager.summarize_chunk(cleaned, max_length=max_length, min_length=min_length)
        chunks_processed = 1
    else:
        paragraphs = split_into_paragraphs(cleaned)
        chunks: list[str] = []
        buffer = ""
        for para in paragraphs:
            if buffer and len(buffer) + len(para) + 2 > max_chunk_chars:
                chunks.append(buffer)
                buffer = para
            else:
                buffer = f"{buffer}\n\n{para}".strip()
        if buffer:
            chunks.append(buffer)

        partials = [
            manager.summarize_chunk(chunk, max_length=110, min_length=25)
            for chunk in chunks
        ]
        combined = " ".join(p for p in partials if p)
        summary = manager.summarize_chunk(combined, max_length=max_length, min_length=min_length)
        chunks_processed = len(chunks)

    return {
        "summary": summary,
        "chunks_processed": chunks_processed,
        "source_word_count": len(cleaned.split()),
        "summary_word_count": len(summary.split()),
    }


def _find_sentence_for_word(word: str, sentences: list[str]) -> str:
    pattern = re.compile(rf"\b{re.escape(word)}\b", re.IGNORECASE)
    for sentence in sentences:
        if pattern.search(sentence):
            return sentence
    return sentences[0] if sentences else ""


def extract_vocabulary(
    text: str,
    manager: IntelligenceModelManager,
    limit: int = 8,
) -> dict[str, Any]:
    """
    Identify difficult words using syllable/length analysis, optional spaCy POS tagging,
    and NLTK WordNet definitions mapped to their source sentence context.
    """
    normalized = normalize_english_text(text)
    if not normalized:
        raise ValueError("Input text must not be empty.")

    sentences = split_into_sentences(normalized)
    nlp = manager.get_spacy_nlp()

    candidates: dict[str, dict[str, Any]] = {}
    if nlp is not None:
        doc = nlp(normalized)
        for token in doc:
            word = token.text.strip()
            low = word.lower()
            if (
                not token.is_alpha
                or token.is_stop
                or low in _STOPWORDS
                or len(low) < 7
            ):
                continue
            syllables = _count_syllables(low)
            if syllables < 3 and len(low) < 9:
                continue
            if low not in candidates:
                candidates[low] = {
                    "word": word,
                    "pos": token.pos_.lower(),
                    "syllables": syllables,
                    "score": syllables * 2 + len(low) * 0.4,
                }
    else:
        for word in _WORD_RE.findall(normalized):
            low = word.lower()
            if low in _STOPWORDS or len(low) < 7:
                continue
            syllables = _count_syllables(low)
            if syllables < 3 and len(low) < 9:
                continue
            if low not in candidates:
                candidates[low] = {
                    "word": word,
                    "pos": None,
                    "syllables": syllables,
                    "score": syllables * 2 + len(low) * 0.4,
                }

    ranked = sorted(candidates.values(), key=lambda item: item["score"], reverse=True)[:limit]
    items: list[dict[str, Any]] = []

    for entry in ranked:
        wn_pos, wn_def = _lookup_wordnet_definition(entry["word"], manager.wordnet_available)
        context_sentence = _find_sentence_for_word(entry["word"], sentences)

        items.append(
            {
                "word": entry["word"],
                "part_of_speech": wn_pos or entry["pos"],
                "definition": wn_def,
                "context_sentence": context_sentence,
                "explanation_source": "wordnet" if wn_def else "needs_wordnet_corpus",
                "syllables": entry["syllables"],
            }
        )

    return {
        "items": items,
        "wordnet_available": manager.wordnet_available,
        "spacy_available": manager.spacy_available,
    }


def explain_selection(
    text: str,
    context: str | None,
    manager: IntelligenceModelManager,
) -> dict[str, Any]:
    """Explain a selected sentence or paragraph in plain language using optional context."""
    selected = normalize_english_text(text)
    if not selected:
        raise ValueError("Selected text must not be empty.")

    ctx = normalize_english_text(context or "")
    if ctx:
        prompt = (
            "Explain the target passage in simple, clear language using the surrounding context. "
            f"Context: {ctx[:600]} "
            f"Target passage: {selected}"
        )
    else:
        prompt = (
            "Explain the following passage in simple, clear language while keeping its exact meaning: "
            f"{selected}"
        )

    explanation = manager.generate_text(prompt, max_new_tokens=220)
    return {
        "selected": selected,
        "used_context": bool(ctx),
        "explanation": explanation,
    }


def extract_key_concepts(
    text: str,
    manager: IntelligenceModelManager,
    limit: int = 8,
) -> dict[str, Any]:
    """Extract key terms and concepts using spaCy (when installed) or frequency-based phrase scoring."""
    normalized = normalize_english_text(text)
    if not normalized:
        raise ValueError("Input text must not be empty.")

    sentences = split_into_sentences(normalized)
    nlp = manager.get_spacy_nlp()
    counts: Counter[str] = Counter()
    display_form: dict[str, str] = {}

    if nlp is not None:
        doc = nlp(normalized)
        for chunk in doc.noun_chunks:
            phrase = normalize_english_text(chunk.text)
            words = [w for w in phrase.split() if w.lower() not in _STOPWORDS and len(w) > 2]
            if not words or len(words) > 4:
                continue
            key = " ".join(words).lower()
            counts[key] += 2
            display_form.setdefault(key, " ".join(words))
        for ent in doc.ents:
            phrase = normalize_english_text(ent.text)
            key = phrase.lower()
            if len(key) >= 3:
                counts[key] += 3
                display_form.setdefault(key, phrase)
    else:
        # Real NLP frequency scoring over filtered content tokens.
        for word in _WORD_RE.findall(normalized):
            low = word.lower()
            if low in _STOPWORDS or len(low) < 4:
                continue
            counts[low] += 1
            display_form.setdefault(low, word)

    concepts: list[dict[str, Any]] = []
    for key, freq in counts.most_common(limit):
        term = display_form[key]
        # Lookup single-word terms in WordNet when available; otherwise quote contextual sentence.
        wn_pos, wn_def = (
            _lookup_wordnet_definition(term, manager.wordnet_available)
            if " " not in term
            else (None, None)
        )
        context_sentence = _find_sentence_for_word(term, sentences)
        concepts.append(
            {
                "term": term,
                "frequency": freq,
                "part_of_speech": wn_pos,
                "explanation": wn_def or context_sentence,
                "explanation_source": "wordnet" if wn_def else "context_sentence",
            }
        )

    return {
        "concepts": concepts,
        "spacy_available": manager.spacy_available,
        "wordnet_available": manager.wordnet_available,
    }
