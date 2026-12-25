"""POST /api/parse: the app sends what someone said and gets the foods back. Moved from app/server/parse.ts."""

import logging
from functools import lru_cache
from typing import Annotated

import anthropic
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, StringConstraints

from app.config import get_settings
from app.llm.claude import ClaudeReader
from app.llm.form import ParseResult

log = logging.getLogger("buke")
router = APIRouter()

# About two minutes of talking. Longer text is more likely a paste or a mistake, and every word costs tokens.
MAX_LETTERS = 2000


class Sentence(BaseModel):
    """What the app sends. Spaces around the text are removed, then it must not be empty."""

    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_LETTERS)]


@lru_cache
def get_reader() -> ClaudeReader | None:
    """
    Made once and shared by every request: the client keeps its connection to Anthropic open, which saves time.
    None when the key is not set.
    """
    settings = get_settings()
    if settings.anthropic_api_key is None:
        return None
    # A phone should not wait the SDK's default 10 minutes. A timeout counts as "cannot reach the AI".
    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key.get_secret_value(), timeout=30)
    return ClaudeReader(client, model=settings.claude_model)


@router.post("/parse")
async def parse(sentence: Sentence, reader: Annotated[ClaudeReader | None, Depends(get_reader)]) -> ParseResult:
    if reader is None:
        raise HTTPException(503, "Food reading is not set up yet. Add ANTHROPIC_API_KEY to backend/.env and restart.")
    reading = await reader.read(sentence.text)
    # Numbers only: what someone ate stays out of the logs.
    log.info(
        "read %d foods with %s, %d tokens in, %d out, $%.5f",
        len(reading.items), reader.model, reading.input_tokens, reading.output_tokens, reading.cost(reader.model),
    )  # fmt: skip
    return ParseResult(items=reading.items)
