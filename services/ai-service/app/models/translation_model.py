"""Singleton manager for loading and running the IndicTrans2 translation model."""

from __future__ import annotations

import logging
import os
from typing import Any

from app.models.gemini_fallback import (
    GeminiUnavailableError,
    gemini_fallback_client,
)
from app.pipelines.preprocessing import SOURCE_LANGUAGE, format_indictrans2_inputs

logger = logging.getLogger(__name__)

DEFAULT_MODEL_NAME = "ai4bharat/indictrans2-en-indic-dist-200M"


class ModelUnavailableError(RuntimeError):
    """Raised when the IndicTrans2 model cannot be loaded or is not ready."""


class TranslationModelManager:
    """Loads IndicTrans2 once on startup and executes batched inference on CPU or CUDA."""

    def __init__(self, model_name: str | None = None) -> None:
        self.model_name = (
            model_name
            or os.getenv("READEASE_MODEL_PATH")
            or os.getenv("READEASE_MODEL_NAME")
            or DEFAULT_MODEL_NAME
        )
        self.device: str = "cpu"
        self.tokenizer: Any = None
        self.model: Any = None
        self.indic_processor: Any = None
        self.is_loaded: bool = False
        self.error: str | None = None
        self.using_indic_processor: bool = False

    def load(self) -> None:
        """Load tokenizer, optional IndicProcessor, and model weights into memory."""
        if self.is_loaded:
            return

        try:
            import torch
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
        except ImportError as exc:
            self.error = (
                "Required ML dependencies are missing. Install them inside the virtualenv: "
                "pip install -r requirements-ml.txt"
            )
            logger.warning("%s (%s)", self.error, exc)
            return

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        hf_token = os.getenv("HF_TOKEN") or os.getenv("HUGGINGFACE_HUB_TOKEN") or None

        try:
            logger.info("Loading IndicTrans2 model '%s' on %s...", self.model_name, self.device)
            self.tokenizer = AutoTokenizer.from_pretrained(
                self.model_name,
                trust_remote_code=True,
                token=hf_token,
            )
            self.model = AutoModelForSeq2SeqLM.from_pretrained(
                self.model_name,
                trust_remote_code=True,
                token=hf_token,
            )
            self.model.to(self.device)
            self.model.eval()

            try:
                from IndicTransToolkit import IndicProcessor

                self.indic_processor = IndicProcessor(inference=True)
                self.using_indic_processor = True
            except ImportError:
                self.indic_processor = None
                self.using_indic_processor = False
                logger.info(
                    "IndicTransToolkit not installed; using built-in English preprocessing "
                    "and IndicTrans2 language-tag formatting."
                )

            self.is_loaded = True
            self.error = None
            logger.info("IndicTrans2 model loaded successfully on %s.", self.device)
        except Exception as exc:  # noqa: BLE001
            self.is_loaded = False
            self.model = None
            self.tokenizer = None
            message = str(exc)

            if "gated" in message.lower() or "401" in message or "403" in message:
                self.error = (
                    f"Model '{self.model_name}' requires Hugging Face access. "
                    f"Accept the license at https://huggingface.co/{self.model_name}, "
                    "then run `hf auth login` (or set HF_TOKEN) and restart the service."
                )
            else:
                self.error = (
                    f"Failed to load model '{self.model_name}': {message}. "
                    "Ensure the model is downloaded locally or set READEASE_MODEL_PATH."
                )
            logger.error("%s", self.error)

    def status(self) -> dict[str, Any]:
        """Return model availability metadata for health checks."""
        return {
            "model_name": self.model_name,
            "model_loaded": self.is_loaded,
            "device": self.device,
            "using_indic_processor": self.using_indic_processor,
            "model_error": self.error,
        }

    def translate_batch(
        self,
        sentences: list[str],
        target_language: str,
        source_language: str = SOURCE_LANGUAGE,
        max_new_tokens: int = 256,
        num_beams: int = 4,
    ) -> list[str]:
        """Translate a batch of English sentences into the target Indic language."""
        if not sentences:
            return []

        if not self.is_loaded or self.model is None or self.tokenizer is None:
            if gemini_fallback_client.is_available():
                logger.info(
                    "Local IndicTrans2 model unavailable; falling back to Gemini (%s) for %d sentence(s).",
                    gemini_fallback_client.model,
                    len(sentences),
                )
                try:
                    return gemini_fallback_client.translate_batch(
                        sentences,
                        target_language=target_language,
                        source_language=source_language,
                    )
                except GeminiUnavailableError as exc:
                    raise ModelUnavailableError(
                        f"{self.error or 'Local translation model is not loaded.'} "
                        f"Gemini fallback also failed: {exc}"
                    ) from exc

            raise ModelUnavailableError(
                self.error
                or f"Translation model '{self.model_name}' is not loaded. Restart the service after installing and downloading the model."
            )

        import torch

        if self.indic_processor is not None:
            prepared_inputs = self.indic_processor.preprocess_batch(
                sentences,
                src_lang=source_language,
                tgt_lang=target_language,
            )
        else:
            prepared_inputs = format_indictrans2_inputs(
                sentences,
                target_language=target_language,
                source_language=source_language,
            )

        encoded = self.tokenizer(
            prepared_inputs,
            truncation=True,
            padding="longest",
            max_length=256,
            return_tensors="pt",
        ).to(self.device)

        with torch.inference_mode():
            generated_tokens = self.model.generate(
                **encoded,
                use_cache=True,
                min_length=0,
                max_new_tokens=max_new_tokens,
                num_beams=num_beams,
                num_return_sequences=1,
            )

        decoded = self.tokenizer.batch_decode(
            generated_tokens,
            skip_special_tokens=True,
            clean_up_tokenization_spaces=True,
        )

        if self.indic_processor is not None:
            return self.indic_processor.postprocess_batch(
                decoded,
                lang=target_language,
            )

        return decoded


# Process-wide singleton loaded once during FastAPI lifespan startup.
translation_model_manager = TranslationModelManager()
