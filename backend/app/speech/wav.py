"""Checks a recording before it goes anywhere, so a wrong or huge file never costs money."""

import io
import wave

from app.api.errors import UserError

# What the app sends: one channel, 16,000 samples a second, 2 bytes each.
RATE = 16_000
SAMPLE_BYTES = 2
# The app stops recording at 60 seconds; the extra second is the time it takes to stop.
MAX_SECONDS = 61
MAX_BYTES = MAX_SECONDS * RATE * SAMPLE_BYTES + 1000  # and room for the header

NOT_AUDIO = "Could not read the recording. Try again, or type it instead."
TOO_LONG = "That recording is too long. Keep it under a minute."


def seconds_of(audio: bytes) -> float:
    """How long the recording is. Raises a friendly error when it is not the kind of WAV the app makes."""
    try:
        with wave.open(io.BytesIO(audio)) as recording:
            kind = (recording.getnchannels(), recording.getframerate(), recording.getsampwidth())
            # Counted from the sound itself, because a header can claim any length.
            sound = recording.readframes(recording.getnframes())
    except (wave.Error, EOFError, ValueError) as error:
        raise UserError(NOT_AUDIO) from error
    if kind != (1, RATE, SAMPLE_BYTES):
        raise UserError(NOT_AUDIO)
    seconds = len(sound) / (RATE * SAMPLE_BYTES)
    if seconds > MAX_SECONDS:
        raise UserError(TOO_LONG)
    return seconds
