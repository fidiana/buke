"""Checks GET /api/status and the settings behind it, without starting a server."""

from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app

NOTHING_SET = dict(ollama_model=None, anthropic_api_key=None, stt_url=None, usda_api_key=None)


def status_with(**settings) -> dict:
    """Asks for the status with made-up settings, so the test does not depend on anyone's .env file."""
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, **(NOTHING_SET | settings))
    response = TestClient(app).get("/api/status")
    assert response.status_code == 200
    return response.json()


def test_reports_what_is_configured():
    assert status_with(ollama_model="some-model") == {"parse": True, "transcribe": False, "demoFoodKey": True}


def test_either_language_model_can_read_sentences():
    assert status_with()["parse"] is False
    assert status_with(anthropic_api_key="a-key")["parse"] is True


def test_voice_and_food_key():
    status = status_with(stt_url="http://speech", usda_api_key="a-key")
    assert status == {"parse": False, "transcribe": True, "demoFoodKey": False}


def test_a_blank_setting_counts_as_not_set(monkeypatch):
    monkeypatch.setenv("OLLAMA_MODEL", "")
    assert Settings(_env_file=None).ollama_model is None


def test_keys_are_hidden_when_settings_are_printed():
    assert "secret-key" not in repr(Settings(_env_file=None, usda_api_key="secret-key"))
