"""Checks the form the language model fills in, without calling any model."""

import pytest
from pydantic import ValidationError

from app.llm.form import ParseResult
from app.llm.prompt import wrap

OLIVE_OIL = {
    "spoken": "some olive oil",
    "food": "oil, olive",
    "brand": None,
    "saidKcal": None,
    "quantity": None,
    "unit": "unspecified",
    "size": None,
    "assumed": [],
}


def test_reads_a_good_answer():
    result = ParseResult.model_validate({"items": [OLIVE_OIL]})
    assert result.items[0].food == "oil, olive"
    assert result.items[0].quantity is None


def test_the_form_has_no_place_for_nutrition():
    fields = ParseResult.model_json_schema()["$defs"]["ParsedItem"]["properties"]
    assert not {"kcal", "calories", "protein", "carbs", "fat"} & fields.keys()


def test_every_field_must_be_filled_in():
    """Structured output needs every field listed as required; null stands for "not said"."""
    item = ParseResult.model_json_schema()["$defs"]["ParsedItem"]
    assert set(item["required"]) == set(item["properties"])


@pytest.mark.parametrize(
    "change",
    [{"unit": "bucket"}, {"kcal": 126}, {"quantity": "lots"}],
    ids=["unknown unit", "invented nutrition field", "amount that is not a number"],
)
def test_refuses_answers_outside_the_form(change):
    with pytest.raises(ValidationError):
        ParseResult.model_validate({"items": [OLIVE_OIL | change]})


def test_the_sentence_is_kept_apart_from_the_instructions():
    assert wrap("two eggs") == "<transcript>two eggs</transcript>"
