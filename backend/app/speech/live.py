"""
Turns speech into text while the person is still talking.

A normal request asks once and gets one answer. A WebSocket stays open, so both sides can keep sending: the sound goes
to Deepgram in small pieces and the words come back as they are recognized.
"""

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from urllib.parse import urlencode

from websockets.asyncio.client import connect

from app.speech.deepgram import OPTIONS, Heard, read_answer
from app.speech.wav import RATE

log = logging.getLogger("buke")

LISTEN_LIVE = "wss://api.deepgram.com/v1/listen"
LIVE_OPTIONS = OPTIONS | {
    # The sound arrives without a file header, so its format is named here.
    "encoding": "linear16",
    "sample_rate": str(RATE),
    "channels": "1",
    # Send first guesses right away, and correct them as more is heard.
    "interim_results": "true",
}


class LiveDeepgram:
    def __init__(self, key: str, address: str = LISTEN_LIVE):
        self.key = key
        self.address = address

    async def listen(self, audio: AsyncIterator[bytes]) -> AsyncIterator[Heard]:
        """Gives everything heard so far, again and again, until the sound ends. The last one is the final text."""
        url = f"{self.address}?{urlencode(LIVE_OPTIONS, doseq=True)}"
        headers = {"Authorization": f"Token {self.key}"}
        async with connect(url, additional_headers=headers, open_timeout=10) as deepgram:

            async def send_all() -> None:
                try:
                    async for piece in audio:
                        await deepgram.send(piece)
                finally:
                    # Asks for the last words, after which Deepgram closes the connection and the loop below ends.
                    await deepgram.send(json.dumps({"type": "CloseStream"}))

            # Sending and receiving happen at the same time.
            sending = asyncio.create_task(send_all())
            try:
                certain: list[str] = []  # finished parts, which no longer change
                unsure: list[str] = []  # only from finished parts: first guesses are often unsure
                async for message in deepgram:
                    part = json.loads(message)
                    if part.get("type") != "Results":
                        continue
                    heard = read_answer(part["channel"])
                    if part.get("is_final"):
                        unsure += heard.unsure
                    yield Heard(" ".join(filter(None, [*certain, heard.text])), list(unsure))
                    if part.get("is_final"):
                        certain.append(heard.text)
                await sending
            finally:
                sending.cancel()
