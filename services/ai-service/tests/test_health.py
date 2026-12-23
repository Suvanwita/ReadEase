from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint_returns_ok_and_model_status():
    response = client.get("/health")
    assert response.status_code == 200

    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "readease-ai-service"
    assert payload["version"] == "0.1.0"

    codes = [item["code"] for item in payload["supported_languages"]]
    assert codes == ["eng_Latn", "hin_Deva", "ben_Beng"]

    assert payload["supported_pairs"] == [
        {"source": "eng_Latn", "target": "hin_Deva"},
        {"source": "eng_Latn", "target": "ben_Beng"},
    ]

    assert "model" in payload
    assert "model_loaded" in payload["model"]
    assert "model_name" in payload["model"]
    assert "device" in payload["model"]


def test_health_endpoint_allows_chrome_extension_cors():
    origin = "chrome-extension://abcdefghijklmnopqrstuvwxyzabcdef"
    response = client.get("/health", headers={"Origin": origin})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == origin
