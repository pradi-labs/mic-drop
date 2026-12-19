"""Emotion range features (#70) on synthetic takes: 3 voice-like "sentences" with pauses between."""

import json
import wave
from pathlib import Path

import numpy as np
import pytest

from app.metrics.emotion import (
    DELTA_KEYS,
    DISTINCT_FULL,
    PAUSE_FLOOR_S,
    SCALES,
    deltas,
    distinctness,
    feature_match,
    features,
    profile_match,
    sentence_spans,
)

SR = 16_000
SEED = Path(__file__).resolve().parents[2] / "supabase" / "seed" / "emotions.json"


def take(path: Path, f0=150.0, amp=0.3, rate=1.0, end_st=0.0, pause_s=0.5, sentences=3) -> Path:
    """Sentences of 2.5 s / rate, each gliding end_st semitones over its last 0.5 s, with
    syllable-like loudness bursts and pause_s of silence between them."""
    rng = np.random.default_rng(0)
    parts = [np.zeros(int(0.4 * SR))]
    for _ in range(sentences):
        dur = 2.5 / rate
        t = np.arange(int(dur * SR)) / SR
        glide = end_st * np.clip((t - (dur - 0.5)) / 0.5, 0, 1)
        f = f0 * (1 + 0.03 * np.sin(2 * np.pi * 0.7 * t)) * 2 ** (glide / 12)
        phase = 2 * np.pi * np.cumsum(f) / SR
        sig = sum(np.sin(k * phase) / k for k in range(1, 9)) / 4
        env = 0.6 + 0.4 * np.abs(np.sin(np.pi * 4 * rate * t))
        parts += [amp * sig * env, np.zeros(int(pause_s * SR))]
    x = np.concatenate(parts)
    x = x + 0.0005 * rng.standard_normal(len(x))
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
    return path


@pytest.fixture(scope="module")
def neutral(tmp_path_factory):
    return features(take(tmp_path_factory.mktemp("n") / "n.wav"), syllables=36)


def test_neutral_take_is_measured(neutral):
    assert neutral["sentences_found"] == 3
    assert neutral["pause_count"] == 2
    assert neutral["pause_s"] == pytest.approx(1.0, abs=0.15)
    assert neutral["pitch_median_hz"] == pytest.approx(150, abs=3)
    assert neutral["rate_sps"] == pytest.approx(36 / neutral["speech_s"], abs=0.01)
    assert neutral["articulation_sps"] > neutral["rate_sps"]
    for k in ("energy_db", "dynamic_range_db", "spectral_tilt_db", "hnr_db", "f1_hz", "mfcc_1"):
        assert neutral[k] is not None, k


def test_no_syllable_count_means_no_rate(tmp_path):
    f = features(take(tmp_path / "a.wav"))
    assert f["rate_sps"] is None and f["articulation_sps"] is None


def test_higher_louder_faster_take_moves_those_features(tmp_path, neutral):
    d = deltas(
        neutral, features(take(tmp_path / "up.wav", f0=200, amp=0.6, rate=1.3), syllables=36)
    )
    assert d["pitch_mean_st"] == pytest.approx(12 * np.log2(200 / 150), abs=0.5)
    assert d["energy_db"] == pytest.approx(6, abs=1.5)
    assert d["rate_pct"] > 20


def test_lower_quieter_slower_take_moves_them_down(tmp_path, neutral):
    d = deltas(
        neutral, features(take(tmp_path / "dn.wav", f0=120, amp=0.12, rate=0.75), syllables=36)
    )
    assert d["pitch_mean_st"] < -3
    assert d["energy_db"] < -6
    assert d["rate_pct"] < -15


def test_sentence_endings(tmp_path, neutral):
    rising = features(take(tmp_path / "r.wav", end_st=4))
    falling = features(take(tmp_path / "f.wav", end_st=-4))
    assert deltas(neutral, rising)["end_contour_st"] > 2
    assert deltas(neutral, falling)["end_contour_st"] < -2
    assert rising["end_contour_min_st"] > 0  # every sentence rose, not just the average


def test_longer_pauses_count(tmp_path, neutral):
    d = deltas(neutral, features(take(tmp_path / "p.wav", pause_s=1.2), syllables=36))
    assert d["pause_pct"] > 80


def test_silence_has_no_speech(tmp_path):
    path = tmp_path / "quiet.wav"
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(np.zeros(SR * 5, dtype=np.int16).tobytes())
    f = features(path, syllables=36)
    assert f["speech_s"] == 0.0
    assert f["pitch_median_hz"] is None


def test_noisy_room_leaves_pauses_unknown(tmp_path):
    path = take(tmp_path / "noisy.wav")
    with wave.open(str(path), "rb") as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2") / 32768
    x = x + 0.05 * np.random.default_rng(1).standard_normal(len(x))  # loud hiss under the voice
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
    f = features(path, syllables=36)
    assert f["pause_count"] is None and f["pause_s"] is None
    assert deltas({"pause_s": 1.0}, f)["pause_pct"] is None
    assert f["sentences_found"] == 1


def test_too_little_voice_has_no_pitch_numbers(tmp_path):
    f = features(take(tmp_path / "short.wav", sentences=1, rate=2.0))  # ~1.25 s voiced
    assert f["pitch_sd_st"] is None and f["pitch_median_hz"] is None
    assert f["energy_db"] is not None  # loudness still measured


def test_sentence_spans_split_at_the_longest_pauses():
    pauses = [(2.0, 2.3), (4.0, 5.0), (6.0, 6.3), (7.0, 8.0)]
    assert sentence_spans((0.5, 10.0), pauses, 3) == [(0.5, 4.0), (5.0, 7.0), (8.0, 10.0)]
    assert sentence_spans((0.5, 10.0), [], 3) == [(0.5, 10.0)]  # read in one breath


def test_deltas_skip_unmeasured_and_floor_the_pause_base():
    a = {"pitch_median_hz": 150, "energy_db": -20, "pause_s": 0.1, "rate_sps": 4.0}
    b = {"pitch_median_hz": None, "energy_db": -17, "pause_s": 0.4, "rate_sps": 5.0}
    d = deltas(a, b)
    assert set(d) == set(DELTA_KEYS)
    assert d["pitch_mean_st"] is None and d["hnr_db"] is None
    assert d["energy_db"] == 3
    assert d["rate_pct"] == 25
    # 0.1 s to 0.4 s of pause is +60% of the 0.5 s floor, not +300%.
    assert d["pause_pct"] == pytest.approx(100 * 0.3 / PAUSE_FLOOR_S)


def test_feature_match():
    up = {"dir": "up", "size": 4}
    assert feature_match(4, up) == 1
    assert feature_match(8, up) == 1
    assert feature_match(2, up) == 0.5
    assert feature_match(-3, up) == 0
    assert feature_match(None, up) is None
    assert feature_match(-2, {"dir": "down", "size": 2}) == 1
    same = {"dir": "same", "size": 1}
    assert feature_match(0.5, same) == 1
    assert feature_match(-1.5, same) == 0.5
    assert feature_match(3, same) == 0


def test_profile_match_weights_key_features():
    profile = {
        "energy_db": {"dir": "up", "size": 4, "key": True},
        "rate_pct": {"dir": "up", "size": 10},
        "hnr_db": {"dir": "same", "size": 1},
    }
    r = profile_match({"energy_db": 4, "rate_pct": -5, "hnr_db": None}, profile)
    assert r["features"] == {"energy_db": 1, "rate_pct": 0, "hnr_db": None}
    assert r["match"] == pytest.approx(2 / 3, abs=1e-3)  # key x2 over the 2 features measured
    assert profile_match({}, profile)["match"] is None


def test_distinctness():
    zero = dict.fromkeys(DELTA_KEYS, 0.0)
    same = distinctness({"a": zero, "b": dict(zero), "c": dict(zero)})
    assert same["score"] == 0

    big = {k: 2 * DISTINCT_FULL * SCALES[k] for k in DELTA_KEYS}
    small = {k: 0.2 * SCALES[k] for k in DELTA_KEYS}
    r = distinctness({"angry": big, "sad": {k: -v for k, v in big.items()}, "calm": small})
    assert r["score"] == 10
    assert len(r["pairs"]) == 3
    assert {r["closest"]["a"], r["closest"]["b"]} == {"angry", "calm"}

    # One typical size apart on every feature, all pairs: 10 * 1 / DISTINCT_FULL.
    one = {k: SCALES[k] for k in DELTA_KEYS}
    r = distinctness({"a": zero, "b": one})
    assert r["score"] == round(10 / DISTINCT_FULL)


def test_distinctness_ignores_unmeasured_features():
    a = dict.fromkeys(DELTA_KEYS, None) | {"energy_db": 0.0}
    b = dict.fromkeys(DELTA_KEYS, None) | {"energy_db": 3.0}
    assert distinctness({"a": a, "b": b})["pairs"][0]["distance"] == pytest.approx(1.0)
    assert distinctness({"a": {}, "b": {}})["score"] is None


def test_seed_profiles_match_the_features_we_measure():
    emotions = json.loads(SEED.read_text())
    assert len(emotions) == 18
    for e in emotions:
        assert set(e["reference_profile"]) == set(DELTA_KEYS), e["id"]
        assert sum(1 for r in e["reference_profile"].values() if r.get("key")) == 3, e["id"]


def test_cli_reads_the_emotion_from_the_file_name():
    from app.cli import emotion_for

    ids = ["sad", "disappointed", "calm", "happy"]
    assert emotion_for("clips/aditya-sad-2.m4a", ids) == "sad"
    assert emotion_for("Neutral.m4a", ids) == "neutral"
    assert emotion_for("so-disappointed.m4a", ids) == "disappointed"
    assert emotion_for("take1.m4a", ids) is None
