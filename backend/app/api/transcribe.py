"""POST /api/transcribe: the app sends a recording and gets the words back."""

import logging
from functools import lru_cache
from typing import Annotated

import httpx2
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from app.api.errors import UserError
from app.config import get_settings
from app.speech.deepgram import Deepgram
from app.speech.wav import MAX_BYTES, TOO_LONG, seconds_of

log = logging.getLogger("buke")
router = APIRouter()


class Transcript(BaseModel):
    text: str
    # Words that may be misheard.
    unsure: list[str]


@lru_cache
def get_listener() -> Deepgram | None:
    """Made once and shared by every request. None when the key is not set."""
    key = get_settings().deepgram_api_key
    if key is None:
        return None
    return Deepgram(httpx2.AsyncClient(timeout=15), key.get_secret_value())


async def read_body(request: Request) -> bytes:
    """Reads the recording piece by piece and stops as soon as it is too big, instead of taking in a huge file first."""
    body = bytearray()
    async for piece in request.stream():
        body += piece
        if len(body) > MAX_BYTES:
            raise UserError(TOO_LONG)
    return bytes(body)


@router.post("/transcribe")
async def transcribe(request: Request, listener: Annotated[Deepgram | None, Depends(get_listener)]) -> Transcript:
    if listener is None:
        raise HTTPException(503, "Voice is not set up yet. Add DEEPGRAM_API_KEY to backend/.env and restart.")
    audio = await read_body(request)
    seconds = seconds_of(audio)
    heard = await listener.transcribe(audio)
    # Numbers only: what someone said stays out of the logs.
    log.info("wrote down %.1f seconds of speech, %d letters", seconds, len(heard.text))
    return Transcript(text=heard.text, unsure=heard.unsure)
