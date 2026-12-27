"""
Turns a recording into text with Deepgram's Nova-3 model.

The recording is only held in memory while this runs. It is never saved, and neither the sound nor the words are logged.
"""

import logging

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


class Deepgram:
    def __init__(self, client: httpx2.AsyncClient, key: str):
        self.client = client
        self.headers = {"Authorization": f"Token {key}", "Content-Type": "audio/wav"}

    async def transcribe(self, audio: bytes) -> str:
        """The words in the recording, or an empty text when there are none."""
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
            return response.json()["results"]["channels"][0]["alternatives"][0]["transcript"].strip()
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
