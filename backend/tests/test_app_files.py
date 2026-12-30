"""Checks that the server hands out the built app when APP_DIR is set, as it is in the container."""

from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app


def client(tmp_path, monkeypatch) -> TestClient:
    """The app, with a made-up built app in a temporary folder."""
    (tmp_path / "index.html").write_text("<h1>Bukë</h1>", encoding="utf-8")
    monkeypatch.setenv("APP_DIR", str(tmp_path))
    get_settings.cache_clear()
    try:
        return TestClient(create_app())
    finally:
        # Forget these settings, so other tests read their own.
        get_settings.cache_clear()


def test_the_home_page_is_the_app(tmp_path, monkeypatch):
    response = client(tmp_path, monkeypatch).get("/")
    assert response.status_code == 200
    assert "Bukë" in response.text


def test_api_routes_still_answer(tmp_path, monkeypatch):
    response = client(tmp_path, monkeypatch).get("/api/status")
    assert response.status_code == 200
    assert "parse" in response.json()


def test_a_missing_file_is_a_normal_error(tmp_path, monkeypatch):
    response = client(tmp_path, monkeypatch).get("/nothing-here.js")
    assert (response.status_code, response.json()) == (404, {"error": "Not Found"})


def test_the_list_of_routes_is_only_for_development(tmp_path, monkeypatch):
    online = client(tmp_path, monkeypatch)
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert online.get(path).status_code == 404

    monkeypatch.delenv("APP_DIR")
    get_settings.cache_clear()
    assert TestClient(create_app()).get("/docs").status_code == 200
