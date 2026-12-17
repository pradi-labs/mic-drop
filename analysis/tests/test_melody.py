"""Melody (#14) on synthetic voices: a steady tone is monotone, a moving one is lively."""

import wave
from pathlib import Path

import numpy as np
import pytest

from app.metrics.melody import (
    MIN_VOICED_S,
    PitchTrack,
    melody,
    pitch_track,
    score_for,
)

SR = 16_000


def voice(path: Path, f0, seconds: float, gaps: list[tuple[float, float]] = ()) -> Path:
    """A buzzy, voice-like tone (harmonics 1 to 8) following f0(t) in Hz, as 16 kHz mono WAV.
    Silent between each (start, end) in gaps."""
    t = np.arange(int(seconds * SR)) / SR
    freq = np.array([f0(x) for x in t]) if callable(f0) else np.full_like(t, f0)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sig = sum(np.sin(k * phase) / k for k in range(1, 9))
    for a, b in gaps:
        sig[int(a * SR) : int(b * SR)] = 0
    peak = np.max(np.abs(sig))
    sig = 0.3 * sig / peak if peak > 0 else sig
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((sig * 32767).astype(np.int16).tobytes())
    return path


def test_steady_tone_is_monotone(tmp_path):
    r = melody(voice(tmp_path / "steady.wav", 180.0, 10))
    assert r["score"] == 0
    assert r["spread"] < 0.3
    assert abs(r["median_hz"] - 180) < 3


def test_lively_tone_scores_high(tmp_path):
    # Swings 6 semitones either side of 200 Hz, twice a second: SD ≈ 6 / sqrt(2) ≈ 4.2.
    lively = voice(
        tmp_path / "lively.wav", lambda t: 200 * 2 ** (6 * np.sin(2 * np.pi * 0.5 * t) / 12), 10
    )
    r = melody(lively)
    assert r["score"] >= 4
    assert 3.5 < r["spread"] < 5


def test_glide_is_lively_and_same_for_deep_and_high_voices(tmp_path):
    # A rising-and-falling glide over an octave, at two different base pitches.
    def glide(base):
        return lambda t: base * 2 ** (abs((t % 4) - 2) / 2)  # 0 to 12 semitones and back

    deep = melody(voice(tmp_path / "deep.wav", glide(100), 8))
    high = melody(voice(tmp_path / "high.wav", glide(220), 8))
    assert deep["score"] >= 4 and high["score"] >= 4
    assert abs(deep["spread"] - high["spread"]) < 0.5  # semitones make voices comparable


def test_octave_jumps_are_dropped(tmp_path):
    # Steady 150 Hz with three 40 ms blips at 300 Hz (what an octave error looks like).
    blips = [(2.0, 2.04), (4.0, 4.04), (6.0, 6.04)]
    path = voice(
        tmp_path / "jumps.wav", lambda t: 300.0 if any(a <= t < b for a, b in blips) else 150.0, 8
    )
    r = melody(path)
    assert r["spread"] < 1.0
    assert r["score"] == 0


def test_too_little_voice_returns_no_score(tmp_path):
    r = melody(voice(tmp_path / "short.wav", 180.0, MIN_VOICED_S - 2))
    assert r["score"] is None
    assert r["status"] == "too little voiced speech"


def test_silence_returns_no_score(tmp_path):
    r = melody(voice(tmp_path / "quiet.wav", 180.0, 6, gaps=[(0, 6)]))
    assert r["score"] is None
    assert all(x is None for x in r["track"])


def test_track_is_every_20_ms_with_gaps(tmp_path):
    r = melody(voice(tmp_path / "gap.wav", 180.0, 8, gaps=[(3.0, 4.0)]))
    assert len(r["track"]) == 400  # 8 s / 20 ms
    assert all(x is None for x in r["track"][160:190])  # inside the silent second
    assert r["track"][50] is not None


@pytest.mark.parametrize(
    ("spread", "score"),
    [
        (0.5, 0),
        (1.2, 1),
        (1.49, 1),
        (1.5, 2),
        (1.8, 3),
        (2.15, 4),
        (2.5, 5),
        (2.85, 6),
        (3.2, 7),
        (3.59, 7),
        (3.6, 8),
        (4.0, 9),
        (4.49, 9),
        (4.5, 10),
        (7.0, 10),
    ],
)
def test_bands(spread, score):
    assert score_for(spread) == score


def test_sing_song_note(tmp_path):
    wild = voice(
        tmp_path / "wild.wav", lambda t: 200 * 2 ** (10 * np.sin(2 * np.pi * 0.5 * t) / 12), 10
    )
    r = melody(wild)
    assert r["score"] == 10
    assert r["note"] == "possibly sing-song"


def _track(times, st):
    return PitchTrack(np.array(times, float), np.array(st, float), 200.0)


def test_end_direction():
    t = np.arange(0, 2, 0.01)
    rising = _track(t, np.where(t > 1.5, (t - 1.5) * 8, 0))  # +4 st over the last 0.5 s
    falling = _track(t, np.where(t > 1.5, -(t - 1.5) * 8, 0))
    flat = _track(t, np.zeros_like(t))
    assert rising.end_direction(0, 2)["direction"] == "rising"
    assert falling.end_direction(0, 2)["direction"] == "falling"
    assert flat.end_direction(0, 2)["direction"] == "flat"
    assert _track([1.9, 1.95], [0, 1]).end_direction(0, 2)["direction"] is None


def test_end_direction_on_real_audio(tmp_path):
    # Steady, then rising 5 semitones over the last half second (upspeak).
    path = voice(tmp_path / "up.wav", lambda t: 180 * 2 ** (max(0, t - 5.5) * 10 / 12), 6)
    assert pitch_track(path).end_direction(0, 6)["direction"] == "rising"


def test_long_creaky_stretches_are_dropped(tmp_path):
    # Steady 200 Hz with two 1-second stretches an octave down (creak or pitch halving).
    def f0(t):
        return 100.0 if (3 <= t < 4 or 6 <= t < 7) else 200.0

    r = melody(voice(tmp_path / "creak.wav", f0, 9))
    assert r["spread"] < 1.0
    assert abs(r["median_hz"] - 200) < 5


def test_high_excited_stretches_are_kept(tmp_path):
    # The same shape upwards: a real excited voice going an octave up for a second is kept.
    def f0(t):
        return 400.0 if (3 <= t < 4 or 6 <= t < 7) else 200.0

    r = melody(voice(tmp_path / "excited.wav", f0, 9))
    assert r["spread"] > 4
