"""Silence detection (app.metrics.silence) on generated audio."""

import wave
from pathlib import Path

import numpy as np

from app.metrics.silence import silences

RATE = 16000


def write(path: Path, parts: list[tuple[float, float]], noise_db: float = -60) -> Path:
    """parts: (seconds, amplitude) of a 200 Hz tone; amplitude 0 = room noise only."""
    rng = np.random.default_rng(0)
    chunks = []
    for secs, amp in parts:
        n = int(secs * RATE)
        tone = amp * np.sin(2 * np.pi * 200 * np.arange(n) / RATE)
        chunks.append(tone + rng.normal(0, 10 ** (noise_db / 20), n))
    data = (np.clip(np.concatenate(chunks), -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(data.tobytes())
    return path


def test_finds_the_gaps_between_speech(tmp_path):
    wav = write(tmp_path / "a.wav", [(1, 0.3), (0.8, 0), (1, 0.3), (0.3, 0), (1, 0.3), (1.5, 0)])
    found = silences(wav, min_s=0.25)
    assert len(found) == 3
    (a, b), (c, d), (e, _f) = found
    assert abs(a - 1.0) < 0.05 and abs(b - 1.8) < 0.05
    assert abs((d - c) - 0.3) < 0.05
    assert abs(e - 4.1) < 0.05
    assert [x for x in found if x[1] - x[0] >= 0.5] == [found[0], found[2]]


def test_works_in_a_noisy_room(tmp_path):
    wav = write(tmp_path / "a.wav", [(1, 0.3), (0.8, 0), (1, 0.3)], noise_db=-35)
    assert len(silences(wav, min_s=0.5)) == 1


def test_no_quiet_moment_at_all_means_cant_tell(tmp_path):
    assert silences(write(tmp_path / "a.wav", [(3, 0.3)])) is None


def test_a_room_too_noisy_to_tell_returns_none(tmp_path):
    # Speech about 7 dB over the hiss (amplitude 0.03 tone vs -40 dBFS noise)
    wav = write(tmp_path / "a.wav", [(1, 0.03), (0.8, 0), (1, 0.03), (0.8, 0), (1, 0.03)], -40)
    assert silences(wav) is None
