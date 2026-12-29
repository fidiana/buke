"""Checks POST /api/transcribe with a pretend Deepgram: no network, no key, no cost."""

import io
import logging
import wave

import httpx2
import pytest
from fastapi.testclient import TestClient

from app.api.transcribe import get_listener
from app.main import create_app
from app.speech.deepgram import Deepgram
from app.speech.hints import HINTS


def recording(seconds=1.0, rate=16_000, channels=1) -> bytes:
    file = io.BytesIO()
    with wave.open(file, "wb") as wav:
        wav.setnchannels(channels)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(b"\0\0" * int(seconds * rate) * channels)
    return file.getvalue()


def heard(text: str, *scores: float) -> httpx2.Response:
    """An answer from Deepgram, with a score for each word when they are given."""
    words = [{"word": word, "confidence": score} for word, score in zip(text.split(), scores, strict=False)]
    return httpx2.Response(
        200, json={"results": {"channels": [{"alternatives": [{"transcript": text, "words": words}]}]}}
    )


class PretendDeepgram:
    """Gives the prepared answers in order and remembers what it was sent."""

    def __init__(self, *answers):
        self.answers, self.requests = list(answers), []

    def answer(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer


def send(audio: bytes, deepgram: PretendDeepgram | None):
    listener = None
    if deepgram:
        listener = Deepgram(httpx2.AsyncClient(transport=httpx2.MockTransport(deepgram.answer)), "a-key")
    app = create_app()
    app.dependency_overrides[get_listener] = lambda: listener
    return TestClient(app).post("/api/transcribe", content=audio, headers={"Content-Type": "audio/wav"})


def test_gives_back_the_words():
    deepgram = PretendDeepgram(heard(" I had 3 eggs. "))
    audio = recording()
    response = send(audio, deepgram)
    assert response.status_code == 200
    assert response.json() == {"text": "I had 3 eggs.", "unsure": []}
    assert deepgram.requests[0].content == audio
    assert deepgram.requests[0].headers["Authorization"] == "Token a-key"


def test_every_request_asks_deepgram_not_to_keep_using_the_recording():
    """A promise to the family. This test must never be removed to make something else work."""
    deepgram = PretendDeepgram(httpx2.Response(503), heard("eggs"))
    send(recording(), deepgram)
    assert len(deepgram.requests) == 2
    for request in deepgram.requests:
        assert request.url.params["mip_opt_out"] == "true"
        assert request.url.params["redact_usage"] == "true"


def test_every_hint_is_sent_as_its_own_word():
    """Deepgram takes one list joined with commas as a single strange word, without an error."""
    deepgram = PretendDeepgram(heard("eggs"))
    send(recording(), deepgram)
    assert deepgram.requests[0].url.params.get_list("keyterm") == HINTS
    assert len(HINTS) <= 100


def test_names_the_words_it_was_not_sure_of():
    response = send(recording(), PretendDeepgram(heard("a cup of skier", 0.99, 0.98, 0.7, 0.67)))
    assert response.json() == {"text": "a cup of skier", "unsure": ["skier"]}


def test_silence_is_an_empty_text():
    assert send(recording(), PretendDeepgram(heard(""))).json() == {"text": "", "unsure": []}


@pytest.mark.parametrize(
    "audio",
    [b"", b"not a recording", b"RIFF\0\0\0\0WAVE", recording(rate=44_100), recording(channels=2)],
    ids=["empty", "text", "header only", "other speed", "stereo"],
)
def test_only_accepts_the_audio_the_app_makes(audio):
    deepgram = PretendDeepgram()
    response = send(audio, deepgram)
    assert response.status_code == 422
    assert "Could not read the recording" in response.json()["error"]
    assert deepgram.requests == []


def test_a_minute_is_fine_and_longer_is_not():
    assert send(recording(60), PretendDeepgram(heard("eggs"))).status_code == 200
    deepgram = PretendDeepgram()
    response = send(recording(62), deepgram)
    assert response.status_code == 422
    assert "too long" in response.json()["error"]
    assert deepgram.requests == []


@pytest.mark.parametrize("first", [httpx2.ConnectError("no network"), httpx2.Response(500), httpx2.Response(429)])
def test_tries_once_more_after_a_hiccup(first):
    assert send(recording(), PretendDeepgram(first, heard("eggs"))).json() == {"text": "eggs", "unsure": []}


@pytest.mark.parametrize(
    "answers",
    [[httpx2.ConnectError("x")] * 2, [httpx2.Response(500)] * 2, [httpx2.Response(401)], [httpx2.Response(402)],
     [httpx2.Response(200, json={"odd": 1})], [httpx2.Response(200, text="not json")]],
    ids=["unreachable", "broken", "wrong key", "no credit", "unknown shape", "not json"],
)  # fmt: skip
def test_failures_become_a_friendly_message(answers):
    response = send(recording(), PretendDeepgram(*answers))
    assert response.status_code == 422
    assert "type it instead" in response.json()["error"]


def test_the_words_are_never_logged(caplog):
    with caplog.at_level(logging.DEBUG, logger="buke"):
        logging.getLogger("buke").propagate = True
        send(recording(), PretendDeepgram(heard("secret burek")))
    assert "wrote down 1.0 seconds" in caplog.text
    assert "burek" not in caplog.text


def test_explains_when_the_key_is_not_set():
    response = send(recording(), None)
    assert response.status_code == 503
    assert "DEEPGRAM_API_KEY" in response.json()["error"]
