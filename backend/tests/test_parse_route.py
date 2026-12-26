"""Checks POST /api/parse with a fake reader, so no test calls Anthropic or costs money."""

from fastapi.testclient import TestClient

from app.api.errors import UserError
from app.api.parse import MAX_LETTERS, get_reader
from app.llm.claude import Reading
from app.llm.form import ParsedItem
from app.main import create_app

BANANA = ParsedItem(spoken="a banana", food="banana, raw", brand=None, quantity=1, unit="piece", size=None, assumed=[],
                    said_kcal=None)  # fmt: skip


class FakeReader:
    model = "claude-haiku-5-5"

    def __init__(self, items=(BANANA,), error=None):
        self.items, self.error, self.heard = list(items), error, []

    async def read(self, sentence):
        self.heard.append(sentence)
        if self.error:
            raise self.error
        return Reading(self.items, input_tokens=1700, output_tokens=90)


def post(body, reader):
    app = create_app()
    app.dependency_overrides[get_reader] = lambda: reader
    return TestClient(app).post("/api/parse", json=body)


def test_gives_back_the_foods_in_the_shape_the_app_expects():
    response = post({"text": "I had a banana"}, FakeReader())
    assert response.status_code == 200
    assert response.json() == {
        "items": [
            {"spoken": "a banana", "food": "banana, raw", "brand": None, "quantity": 1.0, "unit": "piece",
             "size": None, "assumed": [], "saidKcal": None}
        ]
    }  # fmt: skip


def test_spaces_around_the_sentence_are_removed():
    reader = FakeReader()
    post({"text": "  I had a banana \n"}, reader)
    assert reader.heard == ["I had a banana"]


def test_nothing_eaten_is_an_empty_list():
    assert post({"text": "nothing yet"}, FakeReader(items=[])).json() == {"items": []}


def test_empty_missing_or_too_long_text_is_refused_before_calling_the_ai():
    reader = FakeReader()
    for body in ({"text": "   "}, {}, {"text": "a" * (MAX_LETTERS + 1)}):
        response = post(body, reader)
        assert response.status_code == 400
        assert response.json() == {"error": "That request was not understood."}
    assert reader.heard == []


def test_explains_when_the_key_is_not_set():
    response = post({"text": "a banana"}, None)
    assert response.status_code == 503
    assert "ANTHROPIC_API_KEY" in response.json()["error"]


def test_the_readers_message_reaches_the_app():
    response = post({"text": "a banana"}, FakeReader(error=UserError("Cannot reach the AI right now.")))
    assert response.status_code == 422
    assert response.json() == {"error": "Cannot reach the AI right now."}
