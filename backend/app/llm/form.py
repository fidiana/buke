"""
The form the language model fills in for each sentence. Moved from app/shared/types.ts.

Structured output forces the model's answer into exactly this shape. That guarantees the shape, not that the answer
is true, so later steps still check it. The form has no place for calories or any nutrition number: those always come
from a food database, never from the model.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

# Literal works like a TypeScript union of strings: the model can only pick one of these.
Unit = Literal["g", "kg", "oz", "lb", "ml", "l", "tbsp", "tsp", "cup", "piece", "slice", "serving", "bowl", "handful",
               "unspecified"]  # fmt: skip


class ParsedItem(BaseModel):
    """One food or drink from the sentence."""

    # Extra fields are refused, both in the form Claude sees and when its answer is checked.
    model_config = ConfigDict(extra="forbid")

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


class ParseResult(BaseModel):
    """The whole answer: a list, because one sentence often names several foods."""

    model_config = ConfigDict(extra="forbid")

    items: list[ParsedItem]
