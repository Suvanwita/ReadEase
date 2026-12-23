import os

os.environ["READEASE_SKIP_MODEL_LOAD"] = "1"

from fastapi.testclient import TestClient

from app.main import app
from app.models.translation_model import ModelUnavailableError, TranslationModelManager
from app.pipelines.inference import run_translation_pipeline
from app.pipelines.postprocessing import clean_translated_sentence, reconstruct_segments
from app.pipelines.preprocessing import (
    format_indictrans2_inputs,
    prepare_segments,
    split_into_paragraphs,
    split_into_sentences,
)


class _BatchRecordingModel:
    """Test double that records batch calls without returning fake translations."""

    def __init__(self) -> None:
        self.calls: list[tuple[list[str], str, str]] = []

    def status(self) -> dict:
        return {
            "model_name": "stub",
            "model_loaded": True,
            "device": "cpu",
            "using_indic_processor": False,
            "model_error": None,
        }

    def translate_batch(
        self,
        sentences: list[str],
        target_language: str,
        source_language: str = "eng_Latn",
    ) -> list[str]:
        self.calls.append((list(sentences), source_language, target_language))
        return [f"<{target_language}:{i}>" for i in range(len(sentences))]


def test_paragraph_and_sentence_segmentation_preserves_abbreviations():
    text = (
        "Dr. Sen opened the new library. It serves students, e.g. readers with low vision.\n\n"
        "Access is free for everyone! Come visit soon."
    )
    paragraphs = split_into_paragraphs(text)
    assert len(paragraphs) == 2

    sents_p1 = split_into_sentences(paragraphs[0])
    assert len(sents_p1) == 2
    assert sents_p1[0].startswith("Dr. Sen")
    assert "e.g." in sents_p1[1]


def test_long_sentence_chunking_respects_max_chars():
    long_sentence = "Reading accessibility helps many learners, " * 15
    chunks = split_into_sentences(long_sentence, max_chars=120)
    assert len(chunks) > 1
    assert all(len(c) <= 120 for c in chunks)


def test_indictrans2_tag_formatting():
    formatted_hi = format_indictrans2_inputs(["Hello world."], target_language="hin_Deva")
    formatted_bn = format_indictrans2_inputs(["Hello world."], target_language="ben_Beng")
    assert formatted_hi == ["eng_Latn hin_Deva Hello world."]
    assert formatted_bn == ["eng_Latn ben_Beng Hello world."]


def test_postprocessing_cleans_punctuation_and_restores_paragraphs():
    assert clean_translated_sentence("नमस्ते  दुनिया । ") == "नमस्ते दुनिया।"

    prepared, flat = prepare_segments(["First sentence. Second sentence.\n\nThird sentence."])
    assert len(flat) == 3

    reconstructed = reconstruct_segments(prepared, ["T1", "T2", "T3"])
    assert reconstructed == ["T1 T2\n\nT3"]


def test_inference_pipeline_batches_and_maps_segments():
    recorder = _BatchRecordingModel()
    segments = [
        "One sentence. Two sentence.\n\nThree sentence.",
        "Four sentence. Five sentence.",
    ]

    result = run_translation_pipeline(
        segments=segments,
        target_language="hin_Deva",
        model_manager=recorder,
        batch_size=2,
    )

    # 5 sentences with batch_size=2 -> batches of [2, 2, 1]
    assert [len(call[0]) for call in recorder.calls] == [2, 2, 1]
    assert all(call[1] == "eng_Latn" and call[2] == "hin_Deva" for call in recorder.calls)
    assert result.total_sentences == 5
    assert result.original_segments == segments
    assert len(result.translated_segments) == 2
    assert "\n\n" in result.translated_segments[0]


def test_translate_endpoint_returns_503_when_model_unavailable():
    unloaded = TranslationModelManager(model_name="ai4bharat/indictrans2-en-indic-dist-200M")
    unloaded.error = "Model requires Hugging Face authentication."
    app.state.translation_model = unloaded

    client = TestClient(app)
    response = client.post(
        "/translate",
        json={"text": "Reading is fundamental.", "target_language": "hin_Deva"},
    )
    assert response.status_code == 503
    detail = response.json()["detail"]
    assert detail["code"] == "model_unavailable"
    assert "Hugging Face" in detail["message"]


def test_translate_endpoint_validates_request_payload():
    client = TestClient(app)

    # Unsupported target language
    res_lang = client.post(
        "/translate",
        json={"text": "Hello", "target_language": "fra_Latn"},
    )
    assert res_lang.status_code == 422

    # Missing both text and segments
    res_empty = client.post("/translate", json={"target_language": "ben_Beng"})
    assert res_empty.status_code == 422

    # Both text and segments supplied
    res_both = client.post(
        "/translate",
        json={"text": "Hi", "segments": ["Hi"], "target_language": "hin_Deva"},
    )
    assert res_both.status_code == 422


def test_translate_endpoint_returns_mapped_segments_when_model_loaded():
    recorder = _BatchRecordingModel()
    app.state.translation_model = recorder

    client = TestClient(app)
    response = client.post(
        "/translate",
        json={
            "segments": ["Hello world.", "Welcome to ReadEase.\n\nEnjoy reading."],
            "target_language": "ben_Beng",
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["source_language"] == "eng_Latn"
    assert payload["target_language"] == "ben_Beng"
    assert payload["total_sentences"] == 3
    assert len(payload["original_segments"]) == 2
    assert len(payload["translated_segments"]) == 2
    assert "\n\n" in payload["translated_segments"][1]


def test_unloaded_model_manager_raises_clear_error():
    manager = TranslationModelManager()
    try:
        manager.translate_batch(["Hello"], target_language="hin_Deva")
        raise AssertionError("Expected ModelUnavailableError")
    except ModelUnavailableError as exc:
        assert "not loaded" in str(exc).lower()
