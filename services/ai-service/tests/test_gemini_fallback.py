"""Tests for optional automatic Gemini API fallback."""

from __future__ import annotations

import json
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.gemini_fallback import (
    GeminiFallbackClient,
    GeminiUnavailableError,
    gemini_fallback_client,
    load_dotenv_file,
)
from app.models.intelligence_models import (
    IntelligenceModelManager,
    IntelligenceUnavailableError,
)
from app.models.translation_model import ModelUnavailableError, TranslationModelManager


def _mock_httpx_response(text: str, status_code: int = 200) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.text = text
    resp.json.return_value = {
        "candidates": [{"content": {"parts": [{"text": text}]}}],
    }
    return resp


def test_load_dotenv_file_sets_missing_vars_without_overriding(tmp_path: Path, monkeypatch):
    env_file = tmp_path / ".env"
    env_file.write_text(
        "# comment line\n"
        'GEMINI_API_KEY="from-dotenv"\n'
        "export GEMINI_MODEL='gemini-test'\n"
        "EXISTING_VAR=should-not-override\n",
        encoding="utf-8",
    )
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    monkeypatch.setenv("EXISTING_VAR", "already-set")

    load_dotenv_file(env_file)

    assert __import__("os").environ["GEMINI_API_KEY"] == "from-dotenv"
    assert __import__("os").environ["GEMINI_MODEL"] == "gemini-test"
    assert __import__("os").environ["EXISTING_VAR"] == "already-set"


def test_gemini_status_never_exposes_api_key(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "super-secret-key-12345")
    monkeypatch.setenv("READEASE_GEMINI_FALLBACK", "1")
    client = GeminiFallbackClient()

    status = client.status()
    assert status["configured"] is True
    assert status["enabled"] is True
    assert status["available"] is True
    assert "super-secret-key-12345" not in json.dumps(status)


def test_gemini_fallback_can_be_disabled_via_env(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "some-key")
    monkeypatch.setenv("READEASE_GEMINI_FALLBACK", "0")
    client = GeminiFallbackClient()

    assert client.is_available() is False
    status = client.status()
    assert status["configured"] is True
    assert status["enabled"] is False
    assert status["available"] is False


def test_translate_batch_parses_fenced_json_and_checks_count(monkeypatch):
    client = GeminiFallbackClient(api_key="test-key", model="gemini-2.5-flash")

    def fake_post(url, headers, json, timeout):  # noqa: A002
        assert headers["x-goog-api-key"] == "test-key"
        return _mock_httpx_response('```json\n{"translations": ["नमस्ते", "दुनिया"]}\n```')

    monkeypatch.setattr("app.models.gemini_fallback.httpx.post", fake_post)
    result = client.translate_batch(["Hello", "World"], target_language="hin_Deva")
    assert result == ["नमस्ते", "दुनिया"]

    def fake_mismatch(url, headers, json, timeout):  # noqa: A002
        return _mock_httpx_response('{"translations": ["only-one"]}')

    monkeypatch.setattr("app.models.gemini_fallback.httpx.post", fake_mismatch)
    with pytest.raises(GeminiUnavailableError, match="mismatch"):
        client.translate_batch(["Hello", "World"], target_language="hin_Deva")


def test_translation_manager_falls_back_to_gemini_when_unloaded(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("READEASE_GEMINI_FALLBACK", "1")
    monkeypatch.setattr(
        gemini_fallback_client,
        "translate_batch",
        lambda sentences, target_language, source_language="eng_Latn": [
            f"[{target_language}] {s}" for s in sentences
        ],
    )

    manager = TranslationModelManager()
    assert manager.is_loaded is False

    translated = manager.translate_batch(["Hello world."], target_language="hin_Deva")
    assert translated == ["[hin_Deva] Hello world."]


def test_translation_manager_raises_503_path_when_no_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    manager = TranslationModelManager()
    with pytest.raises(ModelUnavailableError):
        manager.translate_batch(["Hello world."], target_language="hin_Deva")


def test_intelligence_manager_falls_back_to_gemini_when_unloaded(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("READEASE_GEMINI_FALLBACK", "1")
    monkeypatch.setattr(
        gemini_fallback_client,
        "generate_text",
        lambda prompt, max_output_tokens=256: "Simple explanation.",
    )
    monkeypatch.setattr(
        gemini_fallback_client,
        "summarize_chunk",
        lambda text, max_length=130, min_length=30: "Short summary.",
    )

    manager = IntelligenceModelManager()
    assert manager.simplify_loaded is False
    assert manager.summarize_loaded is False

    assert manager.generate_text("Explain this") == "Simple explanation."
    assert manager.summarize_chunk("Long article text.") == "Short summary."


def test_intelligence_manager_raises_when_no_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    manager = IntelligenceModelManager()
    with pytest.raises(IntelligenceUnavailableError):
        manager.generate_text("Explain this")
    with pytest.raises(IntelligenceUnavailableError):
        manager.summarize_chunk("Long article text.")


def test_health_and_translate_endpoint_with_gemini_fallback(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("READEASE_GEMINI_FALLBACK", "1")
    monkeypatch.setattr(
        gemini_fallback_client,
        "translate_batch",
        lambda sentences, target_language, source_language="eng_Latn": [
            f"हिंदी:{s}" for s in sentences
        ],
    )

    test_client = TestClient(app)
    app.state.translation_model = TranslationModelManager()
    app.state.intelligence_model = IntelligenceModelManager()

    health = test_client.get("/health")
    assert health.status_code == 200
    assert health.json()["gemini_fallback"]["available"] is True

    resp = test_client.post(
        "/translate",
        json={"segments": ["Reading is accessible."], "target_language": "hin_Deva"},
    )
    assert resp.status_code == 200
    assert resp.json()["translated_segments"] == ["हिंदी:Reading is accessible."]
