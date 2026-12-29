"""
The form the language model fills in for each sentence.

Structured output forces the model's answer into exactly this shape. That guarantees the shape, not that the answer
is true, so later steps still check it. Calories always come from a food database, never from the model. The one
number near them, saidKcal, is only what the person said, copied: the app uses it to notice a mistake and ask, and
never logs it.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

# Literal works like a TypeScript union of strings: the model can only pick one of these.
Unit = Literal["g", "kg", "oz", "lb", "ml", "l", "tbsp", "tsp", "cup", "piece", "slice", "serving", "bowl", "handful",
               "unspecified"]  # fmt: skip


class ParsedItem(BaseModel):
    """One food or drink from the sentence."""

    # Extra fields are refused, both in the form Claude sees and when its answer is checked.
    # validate_by_name lets Python code write said_kcal while the model and the app see saidKcal.
    model_config = ConfigDict(extra="forbid", validate_by_name=True, serialize_by_alias=True)

    # The descriptions are sent to the model with the form, so they are written for it.
    spoken: str = Field(description="The exact words that refer to this food")
    food: str = Field(
        description='Plain English database search term without brand or amount, e.g. "tomato ketchup", "banana, raw"'
    )
    brand: str | None
    # No default value anywhere: every field must be filled in, with null where nothing was said.
    quantity: float | None = Field(description="Null when no amount was said")
    unit: Unit
    size: Literal["small", "medium", "large"] | None
    assumed: list[str] = Field(description="Short notes on anything guessed")
    said_kcal: float | None = Field(
        alias="saidKcal",
        description='Calories the person said for this food, copied from their words: 80 for "a cookie, 80 calories". '
        "Null when they said no number of calories. Never estimate.",
    )


class ParseResult(BaseModel):
    """The whole answer: a list, because one sentence often names several foods."""

    model_config = ConfigDict(extra="forbid")

    items: list[ParsedItem]
