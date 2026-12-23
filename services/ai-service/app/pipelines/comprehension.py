"""Grounded question generation and answer evaluation pipelines for Comprehension Support."""

from __future__ import annotations

import re
from typing import Any

from app.models.intelligence_models import IntelligenceModelManager
from app.pipelines.intelligence import _STOPWORDS, extract_key_concepts
from app.pipelines.preprocessing import normalize_english_text, split_into_sentences

_TOKEN_RE = re.compile(r"[A-Za-z0-9]+(?:['\-][A-Za-z0-9]+)?")


def _extract_content_terms(text: str) -> list[str]:
    tokens = _TOKEN_RE.findall((text or "").lower())
    seen: set[str] = set()
    ordered: list[str] = []
    for tok in tokens:
        if len(tok) < 3 or tok in _STOPWORDS or tok in seen:
            continue
        seen.add(tok)
        ordered.append(tok)
    return ordered


def _select_candidate_sentences(text: str, count: int) -> list[str]:
    """Select informative sentences grounded in the article text."""
    sentences = split_into_sentences(text)
    scored = []
    for idx, sent in enumerate(sentences):
        terms = _extract_content_terms(sent)
        if len(sent.split()) < 8 or len(terms) < 4:
            continue
        scored.append((len(terms), idx, sent))
    scored.sort(key=lambda item: (-item[0], item[1]))
    chosen = sorted(scored[:count], key=lambda item: item[1])
    return [item[2] for item in chosen]


def _build_distractors(correct_term: str, pool: list[str], limit: int = 3) -> list[str]:
    target = correct_term.strip().lower()
    distractors: list[str] = []
    seen = {target}
    for candidate in pool:
        clean = candidate.strip()
        low = clean.lower()
        if not clean or low in seen:
            continue
        seen.add(low)
        distractors.append(clean)
        if len(distractors) >= limit:
            break
    return distractors


def generate_comprehension_exercises(
    text: str,
    manager: IntelligenceModelManager,
    num_mcq: int = 2,
    num_short: int = 2,
) -> dict[str, Any]:
    """
    Generate grounded multiple-choice and short-answer questions using FLAN-T5
    plus extracted important concepts from the article text.
    """
    normalized = normalize_english_text(text)
    if not normalized:
        raise ValueError("Article text must not be empty.")

    total_needed = max(1, num_mcq + num_short)
    candidate_sentences = _select_candidate_sentences(normalized, total_needed)
    if not candidate_sentences:
        raise ValueError("Article text is too short to generate comprehension exercises.")

    concept_data = extract_key_concepts(normalized, manager, limit=8)
    concepts = concept_data["concepts"]
    concept_terms = [c["term"] for c in concepts if c.get("term")]

    mcq_items: list[dict[str, Any]] = []
    short_items: list[dict[str, Any]] = []

    for idx, source_sentence in enumerate(candidate_sentences):
        q_id = f"q_{idx + 1}"

        if len(mcq_items) < num_mcq:
            answer_prompt = (
                "Identify one key word or short phrase (1 to 3 words) that represents the main "
                f"answer from this sentence: {source_sentence}"
            )
            correct_answer = manager.generate_text(answer_prompt, max_new_tokens=24).strip(" .")
            if not correct_answer:
                correct_answer = concept_terms[0] if concept_terms else source_sentence.split()[0]

            question_prompt = (
                f"Write a clear multiple-choice question whose answer is '{correct_answer}', "
                f"based only on this sentence: {source_sentence}"
            )
            question = manager.generate_text(question_prompt, max_new_tokens=64).strip()

            distractors = _build_distractors(
                correct_answer,
                concept_terms + _extract_content_terms(normalized),
                limit=3,
            )
            options = [correct_answer, *distractors]
            # Deterministic rotation so the correct answer is not always first.
            shift = idx % len(options)
            rotated = options[shift:] + options[:shift]

            mcq_items.append(
                {
                    "id": q_id,
                    "type": "mcq",
                    "question": question,
                    "options": rotated,
                    "correct_answer": correct_answer,
                    "source_sentence": source_sentence,
                    "explanation": f"From the article: \"{source_sentence}\"",
                }
            )
        elif len(short_items) < num_short:
            question_prompt = (
                "Write one clear short-answer comprehension question based only on this sentence: "
                f"{source_sentence}"
            )
            question = manager.generate_text(question_prompt, max_new_tokens=64).strip()
            answer_prompt = (
                "Give a concise, factual answer (1 short sentence) to the question using only "
                f"the passage. Passage: {source_sentence} Question: {question}"
            )
            expected_answer = manager.generate_text(answer_prompt, max_new_tokens=64).strip()

            short_items.append(
                {
                    "id": q_id,
                    "type": "short",
                    "question": question,
                    "expected_answer": expected_answer,
                    "key_terms": _extract_content_terms(expected_answer)[:8],
                    "source_sentence": source_sentence,
                    "explanation": f"From the article: \"{source_sentence}\"",
                }
            )

    return {
        "questions": mcq_items + short_items,
        "mcq_count": len(mcq_items),
        "short_count": len(short_items),
        "concepts": concepts,
    }


def evaluate_comprehension_answer(
    question: str,
    user_answer: str,
    expected_answer: str,
    source_sentence: str,
    question_type: str = "short",
) -> dict[str, Any]:
    """
    Evaluate a user's answer against the grounded expected answer and source sentence.
    """
    cleaned_user = normalize_english_text(user_answer)
    cleaned_expected = normalize_english_text(expected_answer)
    cleaned_source = normalize_english_text(source_sentence)

    if not cleaned_user:
        raise ValueError("Please enter or select an answer before submitting.")

    if question_type == "mcq":
        is_correct = cleaned_user.lower() == cleaned_expected.lower()
        return {
            "question": question,
            "question_type": "mcq",
            "user_answer": cleaned_user,
            "expected_answer": cleaned_expected,
            "is_correct": is_correct,
            "verdict": "correct" if is_correct else "needs_improvement",
            "score": 1.0 if is_correct else 0.0,
            "matched_terms": [cleaned_expected] if is_correct else [],
            "missing_terms": [] if is_correct else [cleaned_expected],
            "explanation": (
                f"Correct. This matches the article: \"{cleaned_source}\""
                if is_correct
                else f"Needs improvement. The expected answer is \"{cleaned_expected}\", based on: \"{cleaned_source}\""
            ),
        }

    expected_terms = _extract_content_terms(cleaned_expected)
    if not expected_terms:
        expected_terms = _extract_content_terms(cleaned_source)

    user_terms = set(_extract_content_terms(cleaned_user))
    matched = [term for term in expected_terms if term in user_terms]
    missing = [term for term in expected_terms if term not in user_terms]

    score = round(len(matched) / len(expected_terms), 2) if expected_terms else 0.0
    is_correct = score >= 0.5

    if is_correct:
        explanation = (
            f"Correct. Your answer covers key ideas from the article: \"{cleaned_source}\""
        )
    else:
        hint = ", ".join(missing[:4]) if missing else cleaned_expected
        explanation = (
            f"Needs improvement. Consider including: {hint}. "
            f"Reference from the article: \"{cleaned_source}\""
        )

    return {
        "question": question,
        "question_type": "short",
        "user_answer": cleaned_user,
        "expected_answer": cleaned_expected,
        "is_correct": is_correct,
        "verdict": "correct" if is_correct else "needs_improvement",
        "score": score,
        "matched_terms": matched,
        "missing_terms": missing,
        "explanation": explanation,
    }
