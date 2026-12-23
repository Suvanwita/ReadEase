from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint_returns_ok():
    response = client.get("/health")
    assert response.status_code == 200

    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "readease-ai-service"
    assert payload["version"] == "0.1.0"

    codes = [item["code"] for item in payload["supported_languages"]]
    assert codes == ["eng_Latn", "hin_Deva", "ben_Beng"]


def test_health_endpoint_allows_chrome_extension_cors():
    origin = "chrome-extension://abcdefghijklmnopqrstuvwxyzabcdef"
    response = client.get("/health", headers={"Origin": origin})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == origin
