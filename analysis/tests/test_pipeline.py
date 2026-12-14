"""Pipeline wiring, the weakest-metric pick and the command-line table (#13). No live Groq."""

import sys
import types
import wave
from pathlib import Path

import pytest

from app import pipeline
from app.cli import expected_for, row
from app.pipeline import analyze_wav, weakest
from app.transcribe import parse_response


def silent_wav(path: Path, seconds: float) -> Path:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16_000)
        w.writeframes(b"\0\0" * int(16_000 * seconds))
    return path


def fake_transcriber(seconds: float, wpm: float = 150):
    n = round(wpm * seconds / 60)
    step = seconds / n
    words = [
        {"word": "end." if i % 10 == 9 else "word", "start": i * step, "end": i * step + step * 0.6}
        for i in range(n)
    ]
    return lambda wav: parse_response({"text": "", "words": words})


@pytest.fixture
def no_signal_modules(monkeypatch):
    """Pretend #14 and #15 haven't landed, whatever is on disk."""
    monkeypatch.setattr(pipeline, "_optional", lambda module, name: None)


def test_runs_with_melody_and_volume_missing(tmp_path, no_signal_modules):
    r = analyze_wav(silent_wav(tmp_path / "a.wav", 60), transcriber=fake_transcriber(60))
    assert r["too_short"] is False
    assert r["metrics"]["rate"]["score"] == 5
    assert r["metrics"]["melody"] == {"score": None, "status": "not built yet"}
    assert r["metrics"]["volume"]["score"] is None
    assert r["weakest"] in {"rate", "pause"}
    assert r["duration_s"] == 60.0
    assert len(r["transcript"]["words"]) == 150
    assert "variety" in r["word_choice"]


def test_too_short_skips_scores(tmp_path, no_signal_modules):
    r = analyze_wav(silent_wav(tmp_path / "a.wav", 20), transcriber=fake_transcriber(20))
    assert r["too_short"] is True and r["metrics"] == {} and r["weakest"] is None
    assert r["transcript"]["words"]  # the transcript is still returned


def test_signal_modules_plug_in_and_a_broken_one_is_contained(tmp_path, monkeypatch):
    melody = types.ModuleType("app.metrics.melody")
    melody.melody = lambda wav: {"score": 1, "spread": 1.5}
    volume = types.ModuleType("app.metrics.volume")
    volume.volume = lambda wav: 1 / 0
    volume.silences = lambda wav: []
    monkeypatch.setitem(sys.modules, "app.metrics.melody", melody)
    monkeypatch.setitem(sys.modules, "app.metrics.volume", volume)

    r = analyze_wav(silent_wav(tmp_path / "a.wav", 60), transcriber=fake_transcriber(60))
    assert r["metrics"]["melody"]["score"] == 1
    assert r["metrics"]["volume"]["status"] == "failed"
    assert r["weakest"] == "melody"
    # silences() returned no silent stretches, so no word gap counts as a pause
    assert r["metrics"]["pause"]["pauses"] == []


@pytest.mark.parametrize(
    ("scores", "pick"),
    [
        ({"rate": 3, "pause": 4, "melody": 5, "volume": 5}, "rate"),
        ({"rate": 2, "pause": 2, "melody": 2, "volume": 2}, "pause"),  # tie: pause first
        ({"rate": 4, "pause": 5, "melody": 2, "volume": 2}, "melody"),  # tie: melody before volume
        ({"rate": None, "pause": None, "melody": None, "volume": None}, None),
        ({"rate": 5, "pause": None, "melody": None, "volume": 1}, "volume"),
    ],
)
def test_weakest(scores, pick):
    assert weakest({k: {"score": v} for k, v in scores.items()}) == pick


def test_cli_expected_metric_from_clip_name():
    assert expected_for("~/clips/fast.m4a") == "rate"
    assert expected_for("Trailing-Off.m4a") == "volume"
    assert expected_for("filler-heavy.m4a") == "pause"
    assert expected_for("lively.m4a") is None


def test_cli_row_flags_a_miss():
    r = {
        "speaking_s": 75.0,
        "too_short": False,
        "weakest": "pause",
        "metrics": {
            "rate": {"score": 4, "wpm": 182},
            "pause": {"score": 3, "fillers_per_min": 3.2},
            "melody": {"score": None},
            "volume": {"score": None},
        },
    }
    cells = row("fast.m4a", r)
    assert cells[2] == "4 (182 wpm)" and cells[4] == "-"
    assert cells[-1] == "MISS (wanted rate)"
