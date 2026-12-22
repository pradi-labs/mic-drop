"""A line said several times: Whisper stops after the first go, so the rest is listened to again."""

import wave

import numpy as np
import pytest

from app.audio import wav_duration
from app.exercises import check
from app.pipeline import analyze_wav
from app.repeats import LEAD_S, MAX_PARTS, hear_all, pace
from app.transcribe import TranscribeError, Transcript, Word, parse_response
from app.twister import TWISTERS
from tests.test_twister import A1

LINE = next(t for t in TWISTERS if t.startswith("Toby"))
GO_S = 3.2


def goes_wav(path, times: int, gap: float, tail: float = 0.0):
    """`times` goes of sound, `gap` s of near silence before each."""
    rate, rng = 16000, np.random.default_rng(1)
    parts = []
    for _ in range(times):
        parts += [rng.normal(0, 3, int(gap * rate)), rng.normal(0, 3000, int(GO_S * rate))]
    parts.append(rng.normal(0, 3, int(tail * rate)))
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(np.concatenate(parts).astype("<i2").tobytes())
    return path


def whisper(gap: float, calls: list, goes_heard: int = 1):
    """Writes down `goes_heard` goes from wherever the clip starts, like the real one."""

    def transcriber(wav):
        length = wav_duration(wav)
        calls.append(length)
        # Clips after the first start at most LEAD_S before a go; the whole take starts on a gap.
        lead = gap if len(calls) == 1 else (LEAD_S if gap else 0.0)
        words, step = LINE.split(), GO_S / len(LINE.split())
        out = []
        for g in range(goes_heard):
            at = max(lead, 0.0) + g * (GO_S + gap)
            if at + GO_S > length + 0.05:
                break
            out += [{"word": w, "start": at + i * step, "end": at + (i + 1) * step}
                    for i, w in enumerate(words)]  # fmt: skip
        return parse_response({"text": " ".join(w["word"] for w in out), "words": out})

    return transcriber


@pytest.mark.parametrize("gap", [0.8, 0.0])
def test_three_goes_heard_as_one_still_pass(tmp_path, gap):
    calls = []
    wav = goes_wav(tmp_path / "a.wav", 3, gap)
    r = analyze_wav(wav, transcriber=whisper(gap, calls), exercise="tongue_twister")
    assert len(calls) == 3
    m = r["exercise"]["measures"]
    done = check(A1, m)
    assert done["passed"] is True and done["result"]["clear_pct"] == 100
    # The breaths between goes aren't slow speech: 8 words in 3.2 s.
    assert m["wpm"] == pytest.approx(150, abs=4)


def test_a_transcript_with_every_go_isnt_asked_for_again(tmp_path):
    calls = []
    wav = goes_wav(tmp_path / "a.wav", 3, 0.8, tail=2.0)
    first = Transcript(LINE, [Word("a", 0.8, 0.8 + 3 * GO_S + 2 * 0.8)])
    assert hear_all(wav, first, [(9.0 + 3.0, 14.0)], whisper(0.8, calls)) == first
    assert calls == []


def test_said_once_stays_once(tmp_path):
    calls = []
    wav = goes_wav(tmp_path / "a.wav", 1, 0.8, tail=3.0)
    quiet = [(0.0, 0.8), (4.0, 7.0)]
    t = hear_all(wav, whisper(0.8, [])(goes_wav(tmp_path / "b.wav", 1, 0.8)), quiet,
                 whisper(0.8, calls))  # fmt: skip
    assert calls == [] and len(t.words) == 8


def test_it_stops_when_nothing_more_is_heard_and_never_runs_on(tmp_path):
    wav = goes_wav(tmp_path / "a.wav", 12, 0.0)
    first = Transcript("a", [Word("a", 0.0, 0.5)])
    calls = []

    def nothing(part):
        calls.append(part)
        return Transcript("", [])

    assert len(hear_all(wav, first, None, nothing).words) == 1 and len(calls) == 1
    t = hear_all(wav, first, None, lambda part: Transcript("a", [Word("a", 0.0, 0.5)]))
    assert len(t.words) == MAX_PARTS


def test_dots_for_a_noise_are_nothing_heard(tmp_path):
    first = Transcript("a", [Word("a", 0.0, 0.5)])
    dots = Transcript("...", [Word("...", 0.0, 0.8)])
    wav = goes_wav(tmp_path / "a.wav", 3, 0.0)
    assert hear_all(wav, first, None, lambda part: dots) == first


def test_a_failed_request_is_an_error_not_a_low_score(tmp_path):
    def busy(part):
        raise TranscribeError("limit", 429)

    with pytest.raises(TranscribeError):
        hear_all(
            goes_wav(tmp_path / "a.wav", 3, 0.0), Transcript("a", [Word("a", 0.0, 3.0)]), None, busy
        )


def test_pace_of_nothing():
    assert pace(Transcript("", [])) is None
