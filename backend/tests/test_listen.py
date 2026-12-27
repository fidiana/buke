"""Checks the live connection against a pretend Deepgram that runs on this computer: no key, no cost."""

import json
import threading
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from websockets.sync.server import serve

from app.api.listen import get_live_listener
from app.main import create_app
from app.speech.hints import HINTS
from app.speech.live import LiveDeepgram
from app.speech.wav import MAX_BYTES


def results(text, final=False, score=0.99) -> str:
    words = [{"word": word, "confidence": score} for word in text.split()]
    answer = {"transcript": text, "words": words}
    return json.dumps({"type": "Results", "is_final": final, "channel": {"alternatives": [answer]}})


class PretendDeepgram:
    def __init__(self, answers=(), refuse=False):
        self.answers, self.refuse = answers, refuse
        self.sound, self.options, self.closed_properly = b"", {}, False

    def talk(self, connection) -> None:
        self.options = parse_qs(urlsplit(connection.request.path).query)
        for message in connection:
            if isinstance(message, bytes):
                self.sound += message
            else:
                self.closed_properly = json.loads(message) == {"type": "CloseStream"}
                break
        for answer in self.answers:
            connection.send(answer)

    def __enter__(self):
        def check(connection, request):
            return connection.respond(401, "wrong key") if self.refuse else None

        self.server = serve(self.talk, "127.0.0.1", 0, process_request=check)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.address = f"ws://127.0.0.1:{self.server.socket.getsockname()[1]}"
        return self

    def __exit__(self, *_):
        self.server.shutdown()


def client(listener) -> TestClient:
    app = create_app()
    app.dependency_overrides[get_live_listener] = lambda: listener
    return TestClient(app)


def until_the_end(socket) -> list[dict]:
    messages = [socket.receive_json()]
    while not {"done", "error"} & messages[-1].keys():
        messages.append(socket.receive_json())
    return messages


def test_words_come_back_while_they_are_corrected():
    answers = [
        json.dumps({"type": "Metadata"}),
        results("I had"),
        results("I had 3 eggs", final=True),
        results("and a"),
        results("and a banana.", final=True),
        results("", final=True),
    ]
    with PretendDeepgram(answers) as deepgram:
        with client(LiveDeepgram("a-key", deepgram.address)).websocket_connect("/api/listen") as socket:
            socket.send_bytes(b"\1\2" * 100)
            socket.send_bytes(b"\3\4" * 100)
            socket.send_text("stop")
            messages = until_the_end(socket)
    assert [m["text"] for m in messages] == [
        "I had", "I had 3 eggs", "I had 3 eggs and a", "I had 3 eggs and a banana.", "I had 3 eggs and a banana.",
        "I had 3 eggs and a banana.",
    ]  # fmt: skip
    assert messages[-1]["done"] is True
    assert deepgram.sound == b"\1\2" * 100 + b"\3\4" * 100
    assert deepgram.closed_properly


def test_only_finished_words_count_as_unsure():
    answers = [results("I skied", score=0.3), results("I had", final=True), results("skier", final=True, score=0.6)]
    with PretendDeepgram(answers) as deepgram:
        with client(LiveDeepgram("a-key", deepgram.address)).websocket_connect("/api/listen") as socket:
            socket.send_text("stop")
            last = until_the_end(socket)[-1]
    assert last == {"text": "I had skier", "unsure": ["skier"], "done": True}


def test_the_live_connection_keeps_the_privacy_promise_too():
    with PretendDeepgram() as deepgram:
        with client(LiveDeepgram("a-key", deepgram.address)).websocket_connect("/api/listen") as socket:
            socket.send_text("stop")
            until_the_end(socket)
    assert deepgram.options["mip_opt_out"] == ["true"]
    assert deepgram.options["redact_usage"] == ["true"]
    assert deepgram.options["keyterm"] == HINTS


def test_too_much_sound_is_stopped():
    with PretendDeepgram() as deepgram:
        with client(LiveDeepgram("a-key", deepgram.address)).websocket_connect("/api/listen") as socket:
            socket.send_bytes(b"\0" * (MAX_BYTES + 1))
            assert "too long" in until_the_end(socket)[-1]["error"]
    assert deepgram.sound == b""


def test_a_failure_is_told_to_the_app_so_it_can_send_the_recording_instead():
    with PretendDeepgram(refuse=True) as deepgram:
        with client(LiveDeepgram("a-key", deepgram.address)).websocket_connect("/api/listen") as socket:
            assert "error" in until_the_end(socket)[-1]


@pytest.mark.parametrize("headers, listener", [({}, None), ({"origin": "https://evil.example"}, LiveDeepgram("a-key"))])
def test_refuses_without_a_key_or_from_another_website(headers, listener):
    with pytest.raises(WebSocketDisconnect):
        with client(listener).websocket_connect("/api/listen", headers=headers):
            pass
