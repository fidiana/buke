"""WebSocket /api/listen: the app sends sound while someone talks and gets the words back as they are recognized."""

import asyncio
import logging
from collections.abc import AsyncIterator
from functools import lru_cache
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from websockets.exceptions import WebSocketException

from app.api.errors import UserError
from app.config import get_settings
from app.speech.deepgram import UNAVAILABLE, Heard
from app.speech.live import LiveDeepgram
from app.speech.wav import MAX_BYTES, MAX_SECONDS, RATE, SAMPLE_BYTES, TOO_LONG

log = logging.getLogger("buke")
router = APIRouter()


@lru_cache
def get_live_listener() -> LiveDeepgram | None:
    key = get_settings().deepgram_api_key
    return LiveDeepgram(key.get_secret_value()) if key else None


def from_our_app(socket: WebSocket) -> bool:
    """Browsers let any website open a WebSocket to any server, so check that the page asking is ours."""
    origin = socket.headers.get("origin")
    return origin is None or urlsplit(origin).netloc == socket.headers.get("host")


@router.websocket("/listen")
async def listen(socket: WebSocket, listener: Annotated[LiveDeepgram | None, Depends(get_live_listener)]) -> None:
    if listener is None or not from_our_app(socket):
        return await socket.close()
    await socket.accept()
    size = 0

    async def pieces() -> AsyncIterator[bytes]:
        """The sound, until the app says "stop"."""
        nonlocal size
        while True:
            message = await socket.receive()
            if message["type"] == "websocket.disconnect":
                raise WebSocketDisconnect
            if message.get("text") == "stop":
                return
            piece = message.get("bytes") or b""
            size += len(piece)
            if size > MAX_BYTES:
                raise UserError(TOO_LONG)
            if piece:
                yield piece

    heard = Heard("")
    try:
        # A little longer than the longest recording, so a forgotten connection cannot stay open and cost money.
        async with asyncio.timeout(MAX_SECONDS + 15):
            async for heard in listener.listen(pieces()):
                await socket.send_json({"text": heard.text})
        await socket.send_json({"text": heard.text, "unsure": heard.unsure, "done": True})
        # Numbers only: what someone said stays out of the logs.
        log.info("listened to %.1f seconds of speech, %d letters", size / (RATE * SAMPLE_BYTES), len(heard.text))
    except WebSocketDisconnect:
        return  # the person closed the card
    except UserError as error:
        await socket.send_json({"error": str(error)})
    except (OSError, TimeoutError, WebSocketException, ValueError, KeyError, IndexError) as error:
        # Only the kind of error. The app then sends the whole recording to /api/transcribe instead.
        log.warning("Live listening failed: %s", type(error).__name__)
        await socket.send_json({"error": UNAVAILABLE})
    await socket.close()
