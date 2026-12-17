"""Volume (#15) on synthetic speech: phrases of tone separated by silence."""

import wave
from pathlib import Path

import numpy as np
import pytest

from app.metrics.volume import (
    END_SHARE,
    end_drop_points,
    loudness,
    variety_points,
    volume,
)

SR = 16_000
NOISE_DB = -60.0


def speech(path: Path, phrases: list[dict], gap_s: float = 0.6, seed: int = 0) -> Path:
    """Each phrase: {"s": seconds, "db": level, "fade": dB lost over its last quarter}.
    Phrases are a 200 Hz buzz; gaps are quiet room noise. Written as 16 kHz mono WAV."""
    rng = np.random.default_rng(seed)
    parts = [np.zeros(int(gap_s * SR))]
    for p in phrases:
        n = int(p["s"] * SR)
        t = np.arange(n) / SR
        env_db = np.full(n, float(p["db"]))
        tail = int(n * END_SHARE)
        if p.get("fade"):
            # Linear in dB over the last quarter, down to twice "fade" at the very end.
            env_db[n - tail :] -= np.linspace(0, 2 * p["fade"], tail)
        sig = np.sin(2 * np.pi * 200 * t) * np.sqrt(2) * 10 ** (env_db / 20)  # RMS = db
        parts += [sig, np.zeros(int(gap_s * SR))]
    sig = np.concatenate(parts)
    sig = sig + rng.normal(0, 10 ** (NOISE_DB / 20), sig.size)
    sig = np.clip(sig, -1, 1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((sig * 32767).astype(np.int16).tobytes())
    return path


def steady(n=8, db=-25.0, s=2.0, fade=0.0):
    return [{"s": s, "db": db, "fade": fade} for _ in range(n)]


def test_steady_phrases_no_end_drop(tmp_path):
    r = volume(speech(tmp_path / "steady.wav", steady()))
    assert r["phrases"] == 8
    assert abs(r["end_drop_db"]) < 0.5
    assert r["variety_db"] < 0.5


def test_fading_endings_score_a_big_end_drop(tmp_path):
    r = volume(speech(tmp_path / "trail.wav", steady(fade=10)))
    assert r["end_drop_db"] > 6
    assert end_drop_points(r["end_drop_db"]) <= 1  # 6 to 8 dB gets 1, more than 8 gets 0


def test_trailing_off_scores_lower_than_steady_with_same_variety(tmp_path):
    levels = [-22, -28, -25, -20, -27, -24, -30, -23]
    plain = [{"s": 2.0, "db": d} for d in levels]
    trailing = [{"s": 2.0, "db": d, "fade": 7} for d in levels]
    good = volume(speech(tmp_path / "good.wav", plain))
    bad = volume(speech(tmp_path / "bad.wav", trailing))
    assert good["score"] == 10  # no drop (6 points), SD about 3 dB (4 points)
    assert bad["score"] < good["score"]
    assert bad["end_drop_db"] > good["end_drop_db"] + 5


def test_variety_is_the_spread_of_phrase_levels(tmp_path):
    levels = [-20, -30] * 4  # SD 5 dB
    r = volume(speech(tmp_path / "var.wav", [{"s": 2.0, "db": d} for d in levels]))
    assert 4.5 < r["variety_db"] < 5.5
    assert variety_points(r["variety_db"]) == 4


def test_level_does_not_change_the_score(tmp_path):
    # Same speech 15 dB quieter (mic further away): relative measures stay the same.
    loud = volume(speech(tmp_path / "loud.wav", steady(fade=4, db=-20)))
    quiet = volume(speech(tmp_path / "quiet.wav", steady(fade=4, db=-35)))
    assert abs(loud["end_drop_db"] - quiet["end_drop_db"]) < 0.5
    assert loud["score"] == quiet["score"]


def test_too_few_phrases(tmp_path):
    r = volume(speech(tmp_path / "two.wav", steady(n=2)))
    assert r["score"] is None
    assert r["status"] == "too few phrases"


def test_short_blips_are_not_phrases(tmp_path):
    clip = steady(n=4) + [{"s": 0.3, "db": -15}] * 3
    assert volume(speech(tmp_path / "blips.wav", clip))["phrases"] == 4


def test_quiet_recording_check(tmp_path):
    r = volume(speech(tmp_path / "far.wav", steady(db=-48)))
    assert "move closer to the mic" in r["checks"]
    assert volume(speech(tmp_path / "ok.wav", steady(db=-30)))["checks"] == []


def test_clipping_check(tmp_path):
    r = volume(speech(tmp_path / "hot.wav", steady(db=0)))  # peaks well over full scale: clipped
    assert "too close to the mic" in r["checks"]


def test_mean_db_for_a_span(tmp_path):
    path = speech(tmp_path / "span.wav", [{"s": 2.0, "db": -20}, {"s": 2.0, "db": -30}] * 2)
    loud, _ = loudness(path)
    # gap 0.6, phrase 0.6-2.6, gap, phrase 3.2-5.2
    assert abs(loud.mean_db(0.8, 2.4) - (-20)) < 1
    assert abs(loud.mean_db(3.4, 5.0) - (-30)) < 1
    assert loud.mean_db(2.65, 3.15) is None  # silence only


@pytest.mark.parametrize(
    ("drop", "points"),
    [
        (-1, 6),
        (1.0, 6),
        (1.1, 5),
        (2.0, 5),
        (2.1, 4),
        (3.0, 4),
        (3.1, 3),
        (4.0, 3),
        (4.1, 2),
        (6.0, 2),
        (6.1, 1),
        (8.0, 1),
        (8.1, 0),
    ],
)
def test_end_drop_bands(drop, points):
    assert end_drop_points(drop) == points


@pytest.mark.parametrize(
    ("sd", "points"),
    [
        (0.5, 0),
        (1.0, 1),
        (1.4, 1),
        (1.5, 2),
        (1.9, 2),
        (2.0, 3),
        (2.9, 3),
        (3.0, 4),
        (5.0, 4),
        (5.5, 3),
        (6.0, 3),
        (7.0, 2),
        (7.5, 2),
        (8.0, 1),
        (9.0, 1),
        (9.5, 0),
    ],
)
def test_variety_bands(sd, points):
    assert variety_points(sd) == points


def test_noisy_room_is_not_judged(tmp_path):
    # Speech only about 7 dB above loud room noise (a cafe): no score, and say why.
    path = tmp_path / "cafe.wav"
    speech(path, steady(db=-25.0))
    with wave.open(str(path), "rb") as w:
        data = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768
    noisy = data + np.random.default_rng(1).normal(0, 10 ** (-32 / 20), data.size)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(noisy, -1, 1) * 32767).astype(np.int16).tobytes())
    r = volume(path)
    assert r["score"] is None
    assert r["status"] == "too noisy to judge"
