"""Optional Gemini REST API fallback client for when local ML models are unavailable."""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any

import httpx

logger = logging.getLogger(__name__)

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
DEFAULT_GEMINI_TIMEOUT_SECONDS = 30.0
GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

_TARGET_LANGUAGE_LABELS = {
    "hin_Deva": "Hindi (written in Devanagari script)",
    "ben_Beng": "Bengali (written in Bengali script)",
}

_FALSY_VALUES = frozenset({"0", "false", "no", "off"})


class GeminiUnavailableError(RuntimeError):
    """Raised when the Gemini fallback is not configured or a request fails."""


def load_dotenv_file(env_path: Path | None = None) -> None:
    """
    Load KEY=VALUE pairs from `services/ai-service/.env` into `os.environ`
    without overriding variables that are already set.
    """
    if env_path is None:
        # app/models/gemini_fallback.py -> services/ai-service/.env
        env_path = Path(__file__).resolve().parents[2] / ".env"

    if not env_path.is_file():
        return

    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            if key.startswith("export "):
                key = key[7:].strip()
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
                value = value[1:-1]
            if key and key not in os.environ:
                os.environ[key] = value
    except OSError as exc:
        logger.warning("Could not read .env file at %s: %s", env_path, exc)


def _strip_json_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines:
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    return cleaned


class GeminiFallbackClient:
    """
    Lightweight httpx-based client for the Gemini Developer REST API.
    Used automatically as a fallback only when a local ML model is unavailable
    and GEMINI_API_KEY is configured.
    """

    def __init__(
        self,
        api_key: str | None = None,
        model: str | None = None,
        timeout_seconds: float | None = None,
    ) -> None:
        self._explicit_api_key = api_key
        self._explicit_model = model
        self._explicit_timeout = timeout_seconds

    @property
    def api_key(self) -> str:
        if self._explicit_api_key is not None:
            return self._explicit_api_key.strip()
        return (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()

    @property
    def model(self) -> str:
        if self._explicit_model is not None:
            return self._explicit_model.strip() or DEFAULT_GEMINI_MODEL
        return (os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL

    @property
    def timeout_seconds(self) -> float:
        if self._explicit_timeout is not None:
            return self._explicit_timeout
        raw = os.getenv("GEMINI_TIMEOUT_SECONDS", "").strip()
        if not raw:
            return DEFAULT_GEMINI_TIMEOUT_SECONDS
        try:
            return max(1.0, float(raw))
        except ValueError:
            return DEFAULT_GEMINI_TIMEOUT_SECONDS

    @property
    def enabled(self) -> bool:
        raw = os.getenv("READEASE_GEMINI_FALLBACK", "1").strip().lower()
        return raw not in _FALSY_VALUES

    def is_available(self) -> bool:
        return self.enabled and bool(self.api_key)

    def status(self) -> dict[str, Any]:
        """Return safe status metadata without ever exposing the API key."""
        configured = bool(self.api_key)
        enabled = self.enabled
        return {
            "configured": configured,
            "enabled": enabled,
            "available": configured and enabled,
            "model": self.model,
        }

    def _call_generate_content(
        self,
        prompt: str,
        *,
        system_instruction: str | None = None,
        max_output_tokens: int = 512,
        temperature: float = 0.2,
        response_mime_type: str | None = None,
    ) -> str:
        if not self.is_available():
            raise GeminiUnavailableError(
                "Gemini fallback is not configured. Set GEMINI_API_KEY in your environment "
                "or services/ai-service/.env to enable automatic fallback."
            )

        url = f"{GEMINI_API_BASE}/{self.model}:generateContent"
        generation_config: dict[str, Any] = {
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        }
        if response_mime_type:
            generation_config["responseMimeType"] = response_mime_type

        body: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": generation_config,
        }
        if system_instruction:
            body["systemInstruction"] = {"parts": [{"text": system_instruction}]}

        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }

        try:
            response = httpx.post(
                url,
                headers=headers,
                json=body,
                timeout=self.timeout_seconds,
            )
        except httpx.HTTPError as exc:
            raise GeminiUnavailableError(f"Gemini API request failed: {exc}") from exc

        if response.status_code >= 400:
            detail = response.text[:300]
            raise GeminiUnavailableError(
                f"Gemini API returned HTTP {response.status_code}: {detail}"
            )

        try:
            payload = response.json()
            candidates = payload.get("candidates") or []
            if not candidates:
                raise GeminiUnavailableError("Gemini API returned no candidates.")
            parts = candidates[0].get("content", {}).get("parts") or []
            text = "".join(part.get("text", "") for part in parts if isinstance(part, dict)).strip()
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise GeminiUnavailableError(f"Unexpected Gemini API response format: {exc}") from exc

        if not text:
            raise GeminiUnavailableError("Gemini API returned an empty response.")
        return text

    def generate_text(
        self,
        prompt: str,
        *,
        max_output_tokens: int = 256,
        system_instruction: str | None = None,
        temperature: float = 0.2,
    ) -> str:
        """Generate plain text using Gemini."""
        return self._call_generate_content(
            prompt,
            system_instruction=system_instruction,
            max_output_tokens=max_output_tokens,
            temperature=temperature,
        )

    def translate_batch(
        self,
        sentences: list[str],
        target_language: str,
        source_language: str = "eng_Latn",
    ) -> list[str]:
        """Translate a batch of sentences while preserving exact list length and order."""
        if not sentences:
            return []

        target_label = _TARGET_LANGUAGE_LABELS.get(target_language)
        if not target_label:
            raise ValueError(f"Unsupported target language '{target_language}'.")

        system_instruction = (
            "You are a precise translator. Translate each English sentence into "
            f"{target_label}. Return ONLY valid JSON in the exact format "
            '{"translations": ["..."]} with the exact same number of items and order '
            "as the input array. Preserve numbers, measurements, URLs, and proper nouns."
        )
        prompt = json.dumps({"sentences": sentences}, ensure_ascii=False)
        raw = self._call_generate_content(
            prompt,
            system_instruction=system_instruction,
            max_output_tokens=max(512, len(sentences) * 256),
            temperature=0.1,
            response_mime_type="application/json",
        )

        try:
            data = json.loads(_strip_json_fences(raw))
            translations = data.get("translations")
        except (ValueError, AttributeError) as exc:
            raise GeminiUnavailableError(f"Gemini returned invalid translation JSON: {exc}") from exc

        if not isinstance(translations, list) or len(translations) != len(sentences):
            raise GeminiUnavailableError(
                "Gemini translation count mismatch: "
                f"expected {len(sentences)}, got {len(translations) if isinstance(translations, list) else type(translations).__name__}."
            )

        return [str(item).strip() for item in translations]

    def summarize_chunk(
        self,
        text: str,
        max_length: int = 130,
        min_length: int = 30,
    ) -> str:
        """Summarize a text chunk with length bounds."""
        system_instruction = (
            "You are a reading accessibility assistant. Write a concise, accurate summary "
            f"between {min_length} and {max_length} words using only facts present in the text. "
            "Do not add headings, bullet lists, or preamble."
        )
        return self._call_generate_content(
            text,
            system_instruction=system_instruction,
            max_output_tokens=max(160, max_length * 3),
            temperature=0.2,
        )


load_dotenv_file()

gemini_fallback_client = GeminiFallbackClient()
