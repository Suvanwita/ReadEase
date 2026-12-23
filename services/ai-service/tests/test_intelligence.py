import os

os.environ["READEASE_SKIP_MODEL_LOAD"] = "1"

from fastapi.testclient import TestClient

from app.main import app
from app.models.intelligence_models import (
    IntelligenceModelManager,
    IntelligenceUnavailableError,
)
from app.pipelines.intelligence import extract_numbers_and_measurements

EDUCATIONAL_PARAGRAPH = (
    "Photosynthesis converts solar radiation into biochemical energy inside chloroplast organelles. "
    "Approximately 1% to 2% of incoming light energy is stored as glucose molecules, releasing "
    "oxygen gas as an essential byproduct for aerobic organisms."
)

TECHNICAL_PARAGRAPH = (
    "The microcontroller operates at 3.3 V with a maximum clock frequency of 240 MHz and consumes "
    "15 mW during asynchronous telemetry transmission. Calibration parameters compensate for "
    "temperature drift between -10 °C and 65 °C."
)


class _RecordingIntelligenceModel:
    """Test double capturing exact prompts and chunking without fabricating answers."""

    def __init__(self) -> None:
        self.generate_prompts: list[str] = []
        self.summarize_inputs: list[str] = []
        self.wordnet_available = False
        self.spacy_available = False

    def status(self) -> dict:
        return {
            "device": "cpu",
            "simplify_model": "stub-flan-t5",
            "simplify_loaded": True,
            "simplify_error": None,
            "summarize_model": "stub-distilbart",
            "summarize_loaded": True,
            "summarize_error": None,
            "spacy_available": False,
            "wordnet_available": False,
            "nlp_error": None,
        }

    def get_spacy_nlp(self):
        return None

    def generate_text(self, prompt: str, max_new_tokens: int = 192, num_beams: int = 4) -> str:
        self.generate_prompts.append(prompt)
        # Echo extracted target text numbers so fact-preservation logic can be asserted.
        if "3.3 V" in prompt:
            return "The chip runs on 3.3 V at 240 MHz and uses 15 mW."
        return "Plants turn sunlight into sugar (1% to 2%) and release oxygen."

    def summarize_chunk(self, text: str, max_length: int = 130, min_length: int = 30) -> str:
        self.summarize_inputs.append(text)
        return f"Summary of {len(text.split())} words."


def test_extracts_numbers_and_measurements():
    facts = extract_numbers_and_measurements(TECHNICAL_PARAGRAPH)
    assert "3.3 V" in facts
    assert "240 MHz" in facts
    assert "15 mW" in facts


def test_simplify_endpoint_supports_three_levels_and_tracks_facts():
    stub = _RecordingIntelligenceModel()
    app.state.intelligence_model = stub
    client = TestClient(app)

    for level in ("basic", "intermediate", "detailed"):
        res = client.post("/simplify", json={"text": TECHNICAL_PARAGRAPH, "level": level})
        assert res.status_code == 200
        payload = res.json()
        assert payload["status"] == "ok"
        assert payload["task"] == "simplify"
        assert payload["data"]["level"] == level
        assert "3.3 V" in payload["data"]["preserved_facts"]
        assert "240 MHz" in payload["data"]["preserved_facts"]
        assert "15 mW" in payload["data"]["preserved_facts"]
        assert "-10 °C" in payload["data"]["missing_facts"]
        assert "65 °C" in payload["data"]["missing_facts"]

    # Invalid level rejected
    bad = client.post("/simplify", json={"text": EDUCATIONAL_PARAGRAPH, "level": "expert"})
    assert bad.status_code == 422


def test_summarize_endpoint_chunks_long_articles():
    stub = _RecordingIntelligenceModel()
    app.state.intelligence_model = stub
    client = TestClient(app)

    long_article = "\n\n".join([EDUCATIONAL_PARAGRAPH] * 18)
    res = client.post("/summarize", json={"text": long_article})
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["chunks_processed"] > 1
    assert len(stub.summarize_inputs) == data["chunks_processed"] + 1


def test_vocabulary_endpoint_identifies_difficult_words_with_context():
    stub = _RecordingIntelligenceModel()
    app.state.intelligence_model = stub
    client = TestClient(app)

    res = client.post("/vocabulary", json={"text": EDUCATIONAL_PARAGRAPH, "limit": 5})
    assert res.status_code == 200
    items = res.json()["data"]["items"]
    assert len(items) > 0
    words = {item["word"].lower() for item in items}
    assert any(w in words for w in ("photosynthesis", "biochemical", "chloroplast", "approximately"))
    assert all(item["context_sentence"] for item in items)


def test_explain_endpoint_includes_surrounding_context():
    stub = _RecordingIntelligenceModel()
    app.state.intelligence_model = stub
    client = TestClient(app)

    res = client.post(
        "/explain",
        json={
            "text": "Calibration parameters compensate for temperature drift.",
            "context": TECHNICAL_PARAGRAPH,
        },
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["used_context"] is True
    assert "Context:" in stub.generate_prompts[-1]


def test_concepts_endpoint_extracts_ranked_terms():
    stub = _RecordingIntelligenceModel()
    app.state.intelligence_model = stub
    client = TestClient(app)

    res = client.post("/concepts", json={"text": f"{TECHNICAL_PARAGRAPH} {TECHNICAL_PARAGRAPH}", "limit": 6})
    assert res.status_code == 200
    concepts = res.json()["data"]["concepts"]
    assert len(concepts) > 0
    assert all("term" in c and "explanation" in c and c["frequency"] >= 1 for c in concepts)


def test_unavailable_models_return_503_not_fake_responses():
    unloaded = IntelligenceModelManager()
    unloaded.simplify_error = "Install requirements-ml.txt to load FLAN-T5."
    unloaded.summarize_error = "Install requirements-ml.txt to load DistilBART."
    app.state.intelligence_model = unloaded

    client = TestClient(app)

    r1 = client.post("/simplify", json={"text": EDUCATIONAL_PARAGRAPH, "level": "basic"})
    assert r1.status_code == 503
    assert r1.json()["detail"]["code"] == "model_unavailable"

    r2 = client.post("/summarize", json={"text": EDUCATIONAL_PARAGRAPH})
    assert r2.status_code == 503
    assert r2.json()["detail"]["code"] == "model_unavailable"

    r3 = client.post("/explain", json={"text": "Chloroplasts capture light."})
    assert r3.status_code == 503
    assert r3.json()["detail"]["code"] == "model_unavailable"

    # Direct manager call raises IntelligenceUnavailableError
    try:
        unloaded.generate_text("test")
        raise AssertionError("Expected IntelligenceUnavailableError")
    except IntelligenceUnavailableError:
        pass
