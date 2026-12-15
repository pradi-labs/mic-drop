"""The analysis pipeline (#13, plan 1.3 steps 6 to 9): a 16 kHz mono WAV in, one result out.

Runs the transcript (network) next to the pitch and loudness work (CPU), then the four measured
scores, the Word choice card and the Tonality judgement (#23, a second Groq call), then picks the
weakest metric. Saving is results.py and main.py.

The pitch track and loudness are measured once and shared: Melody and Volume score them, and
Tonality reads them per sentence. One broken metric never sinks the others or the take.
"""

import logging
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app.audio import wav_duration
from app.metrics.melody import melody, pitch_track
from app.metrics.pause import pause
from app.metrics.rate import rate
from app.metrics.silence import silences
from app.metrics.tonality import tonality
from app.metrics.volume import loudness, volume
from app.metrics.words import word_choice
from app.transcribe import Transcript, transcribe

ANALYZER_VERSION = "0.5.0"
MIN_SPEECH_S = 30.0  # plan 1.4: under this, "too short to score"
# Plan 1.4: lowest score wins; ties go to the measured metrics first, tonality last.
TIE_ORDER = ["pause", "rate", "melody", "volume", "tonality"]

log = logging.getLogger("analysis")


def _safe(fn, *args, **kwargs):
    """fn's result, or None if it raised (logged): a measurement the others can do without."""
    try:
        return fn(*args, **kwargs)
    except Exception:
        log.exception("%s failed", getattr(fn, "__name__", fn))
        return None


def _scored(fn, *args, **kwargs) -> dict:
    """A metric's dict, or score None with the error if it raised."""
    try:
        return fn(*args, **kwargs)
    except Exception as e:
        log.exception("%s failed", getattr(fn, "__name__", fn))
        return {"score": None, "status": "failed", "error": str(e)[:200]}


def weakest(metrics: dict[str, dict]) -> str | None:
    scored = [(m["score"], TIE_ORDER.index(name)) for name, m in metrics.items()
              if name in TIE_ORDER and m.get("score") is not None]  # fmt: skip
    if not scored:
        return None
    return TIE_ORDER[min(scored)[1]]


def _transcript_json(t: Transcript) -> dict:
    return {
        "text": t.text,
        "words": [
            {
                "text": w.text,
                "start": round(w.start, 2),
                "end": round(w.end, 2),
                "filler": w.filler,
                "kind": w.kind,
            }
            for w in t.words
        ],
    }


def analyze_wav(wav: Path, transcriber=transcribe, context: dict | None = None) -> dict:
    """Raises TranscribeError if the transcript can't be made (Groq down or out of quota).

    `context`: {"prompt": the prompt's text, "five_words": [...]} for the Tonality judge."""
    context = context or {}
    timings: dict[str, float] = {}  # seconds per stage, for #24 (saved in features.timings_s)

    def timed(name, fn, *args, **kwargs):
        t0 = time.perf_counter()
        try:
            return fn(*args, **kwargs)
        finally:
            timings[name] = round(time.perf_counter() - t0, 2)

    with ThreadPoolExecutor(max_workers=4) as pool:
        t_future = pool.submit(timed, "transcribe", transcriber, wav)
        track_future = pool.submit(timed, "pitch", _safe, pitch_track, wav)
        loud_future = pool.submit(timed, "loudness", _safe, loudness, wav)
        silences_future = pool.submit(timed, "silences", _safe, silences, wav)  # None: word gaps
        t = t_future.result()
        track, measured, quiet = (
            track_future.result(),
            loud_future.result(),
            silences_future.result(),
        )

    melody_r = _scored(melody, wav, track) if track is not None else _failed("pitch")
    volume_r = _scored(volume, wav, measured) if measured is not None else _failed("loudness")
    rate_r = rate(t)
    speaking_s = rate_r.get("speaking_s") or 0.0
    result = {
        "analyzer_version": ANALYZER_VERSION,
        "duration_s": round(wav_duration(wav), 2),
        "speaking_s": speaking_s,
        "transcript": _transcript_json(t),
        "word_choice": word_choice(t),
        "checks": volume_r.get("checks", []),
        "timings_s": timings,
    }
    if speaking_s < MIN_SPEECH_S:
        result.update(too_short=True, metrics={}, weakest=None)
        return result

    metrics = {
        "rate": rate_r,
        "pause": pause(t, quiet),
        "melody": melody_r,
        "volume": volume_r,
        "tonality": timed(
            "tonality",
            _scored,
            tonality,
            t,
            track,
            measured[0] if measured is not None else None,
            prompt=context.get("prompt"),
            five_words=context.get("five_words") or [],
        ),
    }
    result.update(too_short=False, metrics=metrics, weakest=weakest(metrics))
    return result


def _failed(what: str) -> dict:
    return {"score": None, "status": "failed", "error": f"couldn't measure {what}"}
