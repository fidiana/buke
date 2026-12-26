"""
Picks the foods out of a sentence with Claude.

One sentence is one inference: one request to Anthropic, which runs the model once and sends back the filled-in form.
"""

import logging
from dataclasses import dataclass

import anthropic

from app.api.errors import UserError
from app.llm.form import ParsedItem, ParseResult
from app.llm.guard import check, clean
from app.llm.prompt import SYSTEM, wrap

log = logging.getLogger("buke")

# Dollars per million tokens (input, output), from Anthropic's price list. Only used to report costs.
PRICES = {"claude-haiku-5-5": (0.10, 0.50), "claude-sonnet-5-5": (2.00, 10.00), "claude-opus-5-5": (4.00, 20.00)}

MAX_FOODS = 30
NOT_READ = "Could not read the foods in that. Try a shorter sentence."

# Models that can hand a declined request to another model by themselves. Haiku cannot.
WITH_FALLBACKS = ("claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-1", "claude-fable-5-2")


@dataclass
class Reading:
    """What one sentence gave: the foods, and the tokens it cost (what Anthropic charges for)."""

    items: list[ParsedItem]
    input_tokens: int
    output_tokens: int

    def cost(self, model: str) -> float:
        price_in, price_out = PRICES.get(model, (0, 0))
        return (self.input_tokens * price_in + self.output_tokens * price_out) / 1_000_000


class ClaudeReader:
    def __init__(self, client: anthropic.AsyncAnthropic, model: str = "claude-haiku-5-5", effort: str = "low"):
        self.client = client
        self.model = model
        # How hard the model thinks before answering: low, medium, high... More effort is slower and costs more
        # output tokens. Picking foods is easy, so we start low; the scores will tell if that is wrong.
        self.effort = effort

    async def read(self, sentence: str) -> Reading:
        extra = {}
        if self.model.startswith(WITH_FALLBACKS):
            extra = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
        try:
            response = await self.client.beta.messages.parse(
                model=self.model,
                # A ceiling, not a target. Thinking counts toward it, so it is generous.
                max_tokens=16000,
                system=SYSTEM,
                messages=[{"role": "user", "content": wrap(clean(sentence))}],
                # No temperature: current models refuse it. Effort is the setting instead.
                output_config={"effort": self.effort},
                # The form. The SDK turns it into a JSON schema for the model and checks the answer against it.
                output_format=ParseResult,
                **extra,
            )
        except (anthropic.APIConnectionError, anthropic.RateLimitError, anthropic.InternalServerError) as error:
            # The SDK has already retried twice. Anything else (a wrong key, a wrong model name) is our bug, so it
            # goes on to the general error handler, which logs it.
            log.warning("Claude unavailable: %s", type(error).__name__)
            raise UserError("Cannot reach the AI right now. Try again in a minute.") from error
        except ValueError as error:
            # The answer did not fit the form, for example because it was cut off halfway.
            raise UserError(NOT_READ) from error

        # Check why it stopped before reading the answer: a declined or cut-off answer is not a filled-in form.
        if response.stop_reason == "refusal":
            raise UserError("That sentence could not be processed. Try saying it differently.")
        if response.stop_reason != "end_turn" or response.parsed_output is None:
            raise UserError(NOT_READ)

        found = response.parsed_output.items
        items = check(found, sentence)
        if len(items) < len(found):
            # Only the count: what was said stays out of the logs.
            log.warning("Left out %d foods that were not in the sentence", len(found) - len(items))

        return Reading(
            items=items[:MAX_FOODS],
            input_tokens=response.usage.input_tokens,
            output_tokens=response.usage.output_tokens,
        )
