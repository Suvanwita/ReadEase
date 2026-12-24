"""Singleton manager for lightweight Hugging Face intelligence models and NLP resources."""

from __future__ import annotations

import logging
import os
from typing import Any

from app.models.gemini_fallback import (
    GeminiUnavailableError,
    gemini_fallback_client,
)

logger = logging.getLogger(__name__)

DEFAULT_SIMPLIFY_MODEL = "google/flan-t5-small"
DEFAULT_SUMMARIZE_MODEL = "sshleifer/distilbart-cnn-12-6"


class IntelligenceUnavailableError(RuntimeError):
    """Raised when a required intelligence model or NLP resource is unavailable."""


class IntelligenceModelManager:
    """
    Keeps FLAN-T5 (simplification/explanation), DistilBART (summarization),
    and optional spaCy/NLTK WordNet resources separated from API routes.
    """

    def __init__(
        self,
        simplify_model_name: str | None = None,
        summarize_model_name: str | None = None,
    ) -> None:
        self.simplify_model_name = (
            simplify_model_name or os.getenv("READEASE_SIMPLIFY_MODEL") or DEFAULT_SIMPLIFY_MODEL
        )
        self.summarize_model_name = (
            summarize_model_name or os.getenv("READEASE_SUMMARIZE_MODEL") or DEFAULT_SUMMARIZE_MODEL
        )
        self.device: str = "cpu"

        self._simplify_tokenizer: Any = None
        self._simplify_model: Any = None
        self.simplify_loaded: bool = False
        self.simplify_error: str | None = None

        self._summarize_tokenizer: Any = None
        self._summarize_model: Any = None
        self.summarize_loaded: bool = False
        self.summarize_error: str | None = None

        self._spacy_nlp: Any = None
        self.spacy_available: bool = False
        self.wordnet_available: bool = False
        self._nlp_error: str | None = None

    def load(self) -> None:
        """Load available lightweight models once at startup without blocking service boot."""
        self.load_nlp()
        self.load_simplify_model()
        self.load_summarize_model()

    def load_nlp(self) -> None:
        """Probe optional spaCy model and NLTK WordNet corpus."""
        try:
            import spacy

            try:
                self._spacy_nlp = spacy.load("en_core_web_sm")
                self.spacy_available = True
            except OSError:
                self._spacy_nlp = None
                self.spacy_available = False
        except ImportError:
            self._spacy_nlp = None
            self.spacy_available = False

        try:
            from nltk.corpus import wordnet as wn

            # Trigger lightweight access to verify corpus data is downloaded.
            _ = wn.synsets("reading")
            self.wordnet_available = True
            self._nlp_error = None
        except Exception as exc:  # noqa: BLE001
            self.wordnet_available = False
            self._nlp_error = (
                "NLTK WordNet corpus is not available. Install with: "
                "`pip install -r requirements-ml.txt` and run "
                "`python -c \"import nltk; nltk.download('wordnet'); nltk.download('omw-1.4')\"`."
            )
            logger.info("%s (%s)", self._nlp_error, exc)

    def load_simplify_model(self) -> None:
        if self.simplify_loaded:
            return
        try:
            import torch
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
        except ImportError as exc:
            self.simplify_error = (
                "ML dependencies missing for simplification/explanation. "
                "Install with: pip install -r requirements-ml.txt"
            )
            logger.warning("%s (%s)", self.simplify_error, exc)
            return

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        try:
            self._simplify_tokenizer = AutoTokenizer.from_pretrained(self.simplify_model_name)
            self._simplify_model = AutoModelForSeq2SeqLM.from_pretrained(self.simplify_model_name)
            self._simplify_model.to(self.device)
            self._simplify_model.eval()
            self.simplify_loaded = True
            self.simplify_error = None
            logger.info("Loaded simplification model '%s' on %s.", self.simplify_model_name, self.device)
        except Exception as exc:  # noqa: BLE001
            self.simplify_loaded = False
            self.simplify_error = f"Failed to load '{self.simplify_model_name}': {exc}"
            logger.warning("%s", self.simplify_error)

    def load_summarize_model(self) -> None:
        if self.summarize_loaded:
            return
        try:
            import torch
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
        except ImportError as exc:
            self.summarize_error = (
                "ML dependencies missing for summarization. "
                "Install with: pip install -r requirements-ml.txt"
            )
            logger.warning("%s (%s)", self.summarize_error, exc)
            return

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        try:
            self._summarize_tokenizer = AutoTokenizer.from_pretrained(self.summarize_model_name)
            self._summarize_model = AutoModelForSeq2SeqLM.from_pretrained(self.summarize_model_name)
            self._summarize_model.to(self.device)
            self._summarize_model.eval()
            self.summarize_loaded = True
            self.summarize_error = None
            logger.info("Loaded summarization model '%s' on %s.", self.summarize_model_name, self.device)
        except Exception as exc:  # noqa: BLE001
            self.summarize_loaded = False
            self.summarize_error = f"Failed to load '{self.summarize_model_name}': {exc}"
            logger.warning("%s", self.summarize_error)

    def status(self) -> dict[str, Any]:
        return {
            "device": self.device,
            "simplify_model": self.simplify_model_name,
            "simplify_loaded": self.simplify_loaded,
            "simplify_error": self.simplify_error,
            "summarize_model": self.summarize_model_name,
            "summarize_loaded": self.summarize_loaded,
            "summarize_error": self.summarize_error,
            "spacy_available": self.spacy_available,
            "wordnet_available": self.wordnet_available,
            "nlp_error": self._nlp_error,
        }

    def generate_text(
        self,
        prompt: str,
        max_new_tokens: int = 192,
        num_beams: int = 4,
    ) -> str:
        """Run FLAN-T5 generation for simplification or contextual explanation."""
        if not self.simplify_loaded or self._simplify_model is None or self._simplify_tokenizer is None:
            if gemini_fallback_client.is_available():
                logger.info(
                    "Local simplification model unavailable; falling back to Gemini (%s).",
                    gemini_fallback_client.model,
                )
                try:
                    return gemini_fallback_client.generate_text(
                        prompt,
                        max_output_tokens=max(256, max_new_tokens * 2),
                    )
                except GeminiUnavailableError as exc:
                    raise IntelligenceUnavailableError(
                        f"{self.simplify_error or 'Local simplification model is not loaded.'} "
                        f"Gemini fallback also failed: {exc}"
                    ) from exc

            raise IntelligenceUnavailableError(
                self.simplify_error
                or f"Simplification model '{self.simplify_model_name}' is not loaded."
            )

        import torch

        encoded = self._simplify_tokenizer(
            prompt,
            truncation=True,
            max_length=512,
            return_tensors="pt",
        ).to(self.device)

        with torch.inference_mode():
            outputs = self._simplify_model.generate(
                **encoded,
                max_new_tokens=max_new_tokens,
                num_beams=num_beams,
                early_stopping=True,
            )

        return self._simplify_tokenizer.decode(outputs[0], skip_special_tokens=True).strip()

    def summarize_chunk(
        self,
        text: str,
        max_length: int = 130,
        min_length: int = 30,
    ) -> str:
        """Run DistilBART summarization on a single chunk of text."""
        if not self.summarize_loaded or self._summarize_model is None or self._summarize_tokenizer is None:
            if gemini_fallback_client.is_available():
                logger.info(
                    "Local summarization model unavailable; falling back to Gemini (%s).",
                    gemini_fallback_client.model,
                )
                try:
                    return gemini_fallback_client.summarize_chunk(
                        text,
                        max_length=max_length,
                        min_length=min_length,
                    )
                except GeminiUnavailableError as exc:
                    raise IntelligenceUnavailableError(
                        f"{self.summarize_error or 'Local summarization model is not loaded.'} "
                        f"Gemini fallback also failed: {exc}"
                    ) from exc

            raise IntelligenceUnavailableError(
                self.summarize_error
                or f"Summarization model '{self.summarize_model_name}' is not loaded."
            )

        import torch

        encoded = self._summarize_tokenizer(
            text,
            truncation=True,
            max_length=1024,
            return_tensors="pt",
        ).to(self.device)

        with torch.inference_mode():
            outputs = self._summarize_model.generate(
                **encoded,
                max_length=max_length,
                min_length=min(min_length, max(10, max_length // 3)),
                num_beams=4,
                no_repeat_ngram_size=3,
                early_stopping=True,
            )

        return self._summarize_tokenizer.decode(outputs[0], skip_special_tokens=True).strip()

    def get_spacy_nlp(self) -> Any:
        return self._spacy_nlp


intelligence_model_manager = IntelligenceModelManager()
