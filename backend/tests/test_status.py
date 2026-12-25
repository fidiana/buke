"""Checks GET /api/status and the settings behind it, without starting a server."""

from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app

NOTHING_SET = dict(anthropic_api_key=None, stt_url=None, usda_api_key=None)


def status_with(**settings) -> dict:
    """Asks for the status with made-up settings, so the test does not depend on anyone's .env file."""
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, **(NOTHING_SET | settings))
    response = TestClient(app).get("/api/status")
    assert response.status_code == 200
    return response.json()


def test_reports_what_is_configured():
    assert status_with(anthropic_api_key="a-key") == {"parse": True, "transcribe": False, "demoFoodKey": True}


def test_sentences_need_the_anthropic_key():
    assert status_with()["parse"] is False


def test_voice_and_food_key():
    status = status_with(stt_url="http://speech", usda_api_key="a-key")
    assert status == {"parse": False, "transcribe": True, "demoFoodKey": False}


def test_a_blank_setting_counts_as_not_set(monkeypatch):
    monkeypatch.setenv("STT_URL", "")
    assert Settings(_env_file=None).stt_url is None


def test_keys_are_hidden_when_settings_are_printed():
    assert "secret-key" not in repr(Settings(_env_file=None, usda_api_key="secret-key"))
