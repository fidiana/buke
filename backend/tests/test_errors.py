"""Checks that every kind of failure reaches the app as {"error": "message"}."""

from fastapi.testclient import TestClient

from app.api.errors import UserError
from app.main import create_app

SENTENCE = "some olive oil"


def client() -> TestClient:
    """The real app, plus three routes that only exist here."""
    app = create_app()

    @app.get("/explains-itself")
    def explains_itself():
        raise UserError("Try a shorter sentence.")

    @app.get("/breaks")
    def breaks():
        raise ValueError(SENTENCE)

    @app.get("/needs-a-number")
    def needs_a_number(grams: int):
        return grams

    return TestClient(app)


def test_shows_messages_written_for_people():
    response = client().get("/explains-itself")
    assert (response.status_code, response.json()) == (422, {"error": "Try a shorter sentence."})


def test_unknown_address():
    response = client().get("/api/nothing-here")
    assert (response.status_code, response.json()) == (404, {"error": "Not Found"})


def test_input_of_the_wrong_kind():
    response = client().get("/needs-a-number", params={"grams": "lots"})
    assert (response.status_code, response.json()) == (400, {"error": "That request was not understood."})


def test_a_bug_never_shows_or_logs_what_someone_said(caplog):
    response = client().get("/breaks")
    assert (response.status_code, response.json()) == (500, {"error": "Something went wrong. Please try again."})
    assert "ValueError in GET /breaks" in caplog.text
    assert SENTENCE not in caplog.text
