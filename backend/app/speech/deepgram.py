"""
Turns a recording into text with Deepgram's Nova-3 model.

The recording is only held in memory while this runs. It is never saved, and neither the sound nor the words are logged.
"""

import logging
from dataclasses import dataclass, field

import httpx2

from app.api.errors import UserError
from app.speech.hints import HINTS

log = logging.getLogger("buke")

LISTEN = "https://api.deepgram.com/v1/listen"
OPTIONS = {
    "model": "nova-3",
    "language": "en",
    "punctuate": "true",
    "numerals": "true",  # "three eggs" becomes "3 eggs"
    # Privacy: do not use the recording to improve Deepgram's models, and keep our words out of the usage records.
    "mip_opt_out": "true",
    "redact_usage": "true",
    "keyterm": HINTS,
}
UNAVAILABLE = "Cannot write down speech right now. Try again in a minute, or type it instead."


# Deepgram scores each word from 0 to 1. In our test recordings, ordinary words stayed above this and misheard foods
# such as "skier" for skyr fell below it.
SURE = 0.7


@dataclass
class Heard:
    text: str
    # Words it was not sure of, for the app to check when one of them is a food.
    unsure: list[str] = field(default_factory=list)


def read_answer(channel: dict) -> Heard:
    best = channel["alternatives"][0]
    unsure = [word["word"] for word in best.get("words", []) if word["confidence"] < SURE]
    return Heard(best["transcript"].strip(), unsure)


class Deepgram:
    def __init__(self, client: httpx2.AsyncClient, key: str):
        self.client = client
        self.headers = {"Authorization": f"Token {key}", "Content-Type": "audio/wav"}

    async def transcribe(self, audio: bytes) -> Heard:
        """The words in the recording. The text is empty when there are none."""
        response = await self.send(audio)
        if response is None or response.status_code == 429 or response.status_code >= 500:
            # A short hiccup is common, so try once more. Any other error would only fail the same way again.
            response = await self.send(audio)
        if response is None:
            raise UserError(UNAVAILABLE)
        if not response.is_success:
            # Only the number: 401 is a wrong key, 402 means the credit is used up.
            log.error("Deepgram answered %d", response.status_code)
            raise UserError(UNAVAILABLE)
        try:
            return read_answer(response.json()["results"]["channels"][0])
        except (ValueError, KeyError, IndexError, TypeError, AttributeError):
            log.error("Deepgram sent an answer in an unknown shape")
            raise UserError(UNAVAILABLE) from None

    async def send(self, audio: bytes) -> httpx2.Response | None:
        """One request. None when Deepgram could not be reached."""
        try:
            return await self.client.post(LISTEN, params=OPTIONS, headers=self.headers, content=audio)
        except httpx2.HTTPError as error:
            log.warning("Deepgram unavailable: %s", type(error).__name__)
            return None
