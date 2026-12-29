"""Exercise checks (#40): each one passing, failing and unmeasured; the siren's pitch glide."""

import wave
from pathlib import Path

import numpy as np
import pytest

from app import pipeline
from app.exercises import check
from app.pipeline import analyze_wav

R1 = {"check_type": "wpm_band", "check_params": {"min_wpm": 125, "max_wpm": 155}}
P1 = {
    "check_type": "filler_rate",
    "check_params": {"max_per_min": 2, "or_below_baseline_ratio": 0.5},
}
M1 = {"check_type": "pitch_range",
      "check_params": {"high_pct": 90, "low_pct": 10, "min_semitones": 10}}  # fmt: skip
V2 = {"check_type": "end_drop", "check_params": {"max_db": 2, "sentences": 8}}
T2 = {"check_type": "falling_endings",
      "check_params": {"min_fall_semitones": 1, "min_falling": 7, "statements": 8}}  # fmt: skip


@pytest.mark.parametrize(
    ("wpm", "passed", "summary"),
    [(142, True, "142 wpm, inside 125 to 155"), (170, False, "170 wpm, above 125 to 155"),
     (110, False, "110 wpm, below 125 to 155"), (125, True, "125 wpm, inside 125 to 155")],
)  # fmt: skip
def test_pace_lock(wpm, passed, summary):
    r = check(R1, {"wpm": wpm})
    assert r["passed"] is passed and r["result"]["summary"] == summary


def test_swap_the_um():
    assert check(P1, {"fillers_per_min": 1.5})["passed"] is True
    assert check(P1, {"fillers_per_min": 3.0})["passed"] is False
    r = check(P1, {"fillers_per_min": 3.0}, {"fillers_per_min": 7.0})
    assert r["passed"] is True and r["result"]["baseline_target"] == 3.5
    assert r["result"]["summary"] == "3 fillers a minute, goal 3.5 or fewer (half your usual)"
    # Half of a low baseline is the harder goal, so the line shows the fixed one.
    r = check(P1, {"fillers_per_min": 1.5}, {"fillers_per_min": 3.0})
    assert r["result"]["summary"] == "1.5 fillers a minute, goal 2 or fewer"
    assert (
        check(P1, {"fillers_per_min": 3.0})["result"]["summary"]
        == "3 fillers a minute, goal 2 or fewer"
    )
    assert check(P1, {"fillers_per_min": 4.0}, {"fillers_per_min": 7.0})["passed"] is False


def test_siren():
    r = check(M1, {"pitch_p10": -6.0, "pitch_p90": 5.2, "voiced_s": 40.0})
    assert r["passed"] is True and r["result"]["range_st"] == 11.2
    assert check(M1, {"pitch_p10": -3.0, "pitch_p90": 4.0})["passed"] is False


def test_land_the_last_word():
    assert check(V2, {"end_drop_db": 1.4})["passed"] is True
    r = check(V2, {"end_drop_db": 3.1, "phrases": 9})
    assert (
        r["passed"] is False and r["result"]["summary"] == "Endings drop 3.1 dB, goal 2 dB or less"
    )


def ending(st, question=False):
    return {"text": "It works.", "question": question, "end_st": st}


def test_land_it_down():
    seven = [ending(-1.2)] * 7 + [ending(0.4)]
    r = check(T2, {"endings": seven})
    assert r["passed"] is True and r["result"]["summary"] == "7 of 8 endings landed down, goal 7"
    six = [ending(-1.2)] * 6 + [ending(-0.9), ending(2.0)]
    assert check(T2, {"endings": six})["passed"] is False
    # Questions and unmeasured endings aren't counted.
    r = check(T2, {"endings": seven + [ending(3.0, question=True), ending(None)]})
    assert r["result"]["measured"] == 8


def test_land_it_down_scales_the_goal_to_the_endings_heard():
    # The transcript joined two pairs of lines: 6 of 6 is a perfect take, so it passes.
    r = check(T2, {"endings": [ending(-1.2)] * 6})
    assert r["passed"] is True and r["result"]["summary"] == "6 of 6 endings landed down, goal 6"
    assert check(T2, {"endings": [ending(-1.2)] * 5 + [ending(0.4)]})["passed"] is False
    assert check(T2, {"endings": [ending(-1.2)] * 5})["result"]["min_falling"] == 5
    # Split lines raise it: 9 heard needs 8.
    assert check(T2, {"endings": [ending(-1.2)] * 8 + [ending(0.4)]})["result"]["min_falling"] == 8


def test_land_it_down_with_too_few_endings_is_unmeasured():
    r = check(T2, {"endings": [ending(-1.2)] * 4})
    assert r["passed"] is None and "enough" in r["result"]["summary"]


@pytest.mark.parametrize("ex", [R1, P1, M1, V2, T2])
def test_nothing_measured_is_neither_pass_nor_fail(ex):
    r = check(ex, {})
    assert r["passed"] is None and r["result"]["summary"]


def test_an_unchecked_exercise_says_so():
    r = check({"check_type": "llm_intents", "check_params": {}}, {"wpm": 140})
    assert r["passed"] is None and "isn't checked" in r["result"]["summary"]


def glide(path: Path, lo_hz: float, hi_hz: float, seconds: float = 8.0) -> Path:
    """A siren: up and back down, pitch moving evenly in semitones, with a few harmonics."""
    rate = 16_000
    t = np.arange(int(rate * seconds)) / rate
    up = np.minimum(t, seconds - t) / (seconds / 2)  # 0 -> 1 -> 0
    f = lo_hz * (hi_hz / lo_hz) ** up
    return write_voice(path, f, rate)


def write_voice(path: Path, f: np.ndarray, rate: int = 16_000) -> Path:
    """A voice-like tone that follows `f` (Hz for each sample), with a few harmonics."""
    phase = 2 * np.pi * np.cumsum(f) / rate
    x = sum(np.sin(k * phase) / k for k in (1, 2, 3)) * 0.3
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes((x * 32767).astype(np.int16).tobytes())
    return path


def siren_range(wav: Path) -> float:
    m = analyze_wav(wav, exercise="pitch_range")["exercise"]["measures"]
    return check(M1, m)["result"]["range_st"]


def test_the_siren_measures_a_full_slide(tmp_path):
    # An octave is 12 semitones: the 10th to 90th percentile of an even slide is 80% of it.
    assert siren_range(glide(tmp_path / "s.wav", 150, 300)) == pytest.approx(0.8 * 12, abs=1)


def test_a_creaky_ending_is_not_siren_range(tmp_path):
    # Read plainly, two semitones either way, with the last fifth of each 2 s sentence an octave
    # down, as a creaky voice is (#162 review). That used to pass as a slide.
    t = np.arange(16_000 * 20) / 16_000
    f = 200 * 2 ** (2 * np.sin(2 * np.pi * 0.7 * t) / 12)
    f = np.where(t % 2 > 1.6, f / 2, f)
    assert siren_range(write_voice(tmp_path / "creak.wav", f)) < 5


def test_a_siren_take_is_never_transcribed(tmp_path):
    def no_transcript(wav):
        raise AssertionError("the siren needs no words")

    r = analyze_wav(glide(tmp_path / "s.wav", 150, 600), transcriber=no_transcript,
                    exercise="pitch_range")  # fmt: skip
    m = r["exercise"]["measures"]
    assert check(M1, m)["passed"] is True
    assert "metrics" not in r and r["transcript"]["words"] == []


def test_an_exercise_take_skips_the_judge_and_the_too_short_rule(tmp_path, monkeypatch):
    from tests.test_pipeline import fake_transcriber, silent_wav

    monkeypatch.setattr(pipeline, "tonality", lambda *a, **k: 1 / 0)
    r = analyze_wav(silent_wav(tmp_path / "a.wav", 20), transcriber=fake_transcriber(20),
                    exercise="wpm_band")  # fmt: skip
    m = r["exercise"]["measures"]
    assert 145 <= m["wpm"] <= 155 and check(R1, m)["passed"] is True
    assert len(m["endings"]) == 5


def test_every_green_room_exercise_has_a_check():
    # #81: the Green Room lists an exercise only when a take of it can pass or fail. The Emotion
    # range is scored on its own path (range_score.py); Spotlight Flight is a game, not in the seed.
    import json

    from app.exercises import CHECKS

    seed = Path(__file__).resolve().parents[2] / "supabase" / "seed" / "exercises.json"
    listed = [e for e in json.loads(seed.read_text()) if e.get("in_app") or e.get("green_room")]
    assert {e["id"] for e in listed} == {
        "R5-rush-and-land", "P1-swap-the-um", "M1-siren", "V2-land-the-last-word",
        "T2-land-it-down", "T5-emotion-range", "A1-tongue-twister",
    }  # fmt: skip
    for e in listed:
        assert e["check_type"] in CHECKS or e["check_type"] == "emotion_range", e["id"]
