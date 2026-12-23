import os

os.environ["READEASE_SKIP_MODEL_LOAD"] = "1"

from fastapi.testclient import TestClient

from app.main import app
from app.models.intelligence_models import IntelligenceModelManager

ARTICLE_TEXT = (
    "Photosynthesis converts solar energy into chemical energy inside plant chloroplasts. "
    "Chlorophyll pigments absorb blue and red light wavelengths while reflecting green light. "
    "During the Calvin cycle, plants fix carbon dioxide into glucose sugars used for growth. "
    "Oxygen gas is released as an essential byproduct that supports aerobic life on Earth."
)


class _StubComprehensionModel:
    wordnet_available = False
    spacy_available = False

    def get_spacy_nlp(self):
        return None

    def generate_text(self, prompt: str, max_new_tokens: int = 192, num_beams: int = 4) -> str:
        if "1 to 3 words" in prompt:
            return "chloroplasts"
        if "multiple-choice question" in prompt:
            return "Where does photosynthesis convert solar energy into chemical energy?"
        if "short-answer comprehension question" in prompt:
            return "What gas is released as a byproduct of photosynthesis?"
        if "concise, factual answer" in prompt:
            return "Oxygen gas is released to support aerobic life."
        return "Grounded response."


def test_generate_comprehension_returns_mcq_short_and_concepts():
    app.state.intelligence_model = _StubComprehensionModel()
    client = TestClient(app)

    res = client.post(
        "/comprehension/generate",
        json={"text": ARTICLE_TEXT, "num_mcq": 2, "num_short": 2},
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["mcq_count"] == 2
    assert data["short_count"] == 2
    assert len(data["questions"]) == 4
    assert len(data["concepts"]) > 0

    mcq = next(q for q in data["questions"] if q["type"] == "mcq")
    assert mcq["correct_answer"] in mcq["options"]
    assert len(mcq["options"]) == 4
    assert mcq["source_sentence"] in ARTICLE_TEXT

    short = next(q for q in data["questions"] if q["type"] == "short")
    assert short["expected_answer"]
    assert short["source_sentence"] in ARTICLE_TEXT


def test_evaluate_mcq_correct_and_incorrect():
    client = TestClient(app)

    ok_res = client.post(
        "/comprehension/evaluate",
        json={
            "question": "Where does photosynthesis happen?",
            "user_answer": "Chloroplasts",
            "expected_answer": "chloroplasts",
            "source_sentence": "Photosynthesis converts solar energy into chemical energy inside plant chloroplasts.",
            "question_type": "mcq",
        },
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["data"]["verdict"] == "correct"
    assert ok_res.json()["data"]["is_correct"] is True

    bad_res = client.post(
        "/comprehension/evaluate",
        json={
            "question": "Where does photosynthesis happen?",
            "user_answer": "mitochondria",
            "expected_answer": "chloroplasts",
            "source_sentence": "Photosynthesis converts solar energy into chemical energy inside plant chloroplasts.",
            "question_type": "mcq",
        },
    )
    assert bad_res.status_code == 200
    assert bad_res.json()["data"]["verdict"] == "needs_improvement"
    assert bad_res.json()["data"]["is_correct"] is False


def test_evaluate_short_answer_checks_source_terms():
    client = TestClient(app)

    good = client.post(
        "/comprehension/evaluate",
        json={
            "question": "What gas is released?",
            "user_answer": "Oxygen gas is released for aerobic life.",
            "expected_answer": "Oxygen gas is released to support aerobic life.",
            "source_sentence": "Oxygen gas is released as an essential byproduct that supports aerobic life on Earth.",
            "question_type": "short",
        },
    )
    assert good.status_code == 200
    assert good.json()["data"]["is_correct"] is True
    assert good.json()["data"]["score"] >= 0.5

    weak = client.post(
        "/comprehension/evaluate",
        json={
            "question": "What gas is released?",
            "user_answer": "nitrogen",
            "expected_answer": "Oxygen gas is released to support aerobic life.",
            "source_sentence": "Oxygen gas is released as an essential byproduct that supports aerobic life on Earth.",
            "question_type": "short",
        },
    )
    assert weak.status_code == 200
    assert weak.json()["data"]["verdict"] == "needs_improvement"
    assert "oxygen" in weak.json()["data"]["missing_terms"]


def test_generate_returns_503_when_model_not_loaded():
    unloaded = IntelligenceModelManager()
    unloaded.simplify_error = "Install requirements-ml.txt to load FLAN-T5."
    app.state.intelligence_model = unloaded
    client = TestClient(app)

    res = client.post("/comprehension/generate", json={"text": ARTICLE_TEXT})
    assert res.status_code == 503
    assert res.json()["detail"]["code"] == "model_unavailable"
