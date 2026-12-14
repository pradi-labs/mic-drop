"""The analysis pipeline (#13, plan 1.3 steps 6 to 8): a 16 kHz mono WAV in, one result out.

Runs the transcript (network) next to the pitch and loudness work (CPU), then the four measured
scores and the Word choice card, then picks the weakest metric. Saving is Thursday's job.

Contract for the signal modules (#14, #15). Each takes the WAV path and returns a dict with a
"score" key (0 to 5, or None), plus whatever numbers explain it:
  app.metrics.melody.melody(wav: Path) -> dict
  app.metrics.volume.volume(wav: Path) -> dict          (may add a "checks" list)
Silent stretches come from app.metrics.silence.silences(wav), for Pause here and for Volume's
phrase ends.
Until a module exists its metric reports {"score": None, "status": "not built yet"}.
"""

import importlib
import logging
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from app.audio import wav_duration
from app.metrics.pause import pause
from app.metrics.rate import rate
from app.metrics.silence import silences
from app.metrics.words import word_choice
from app.transcribe import Transcript, transcribe

ANALYZER_VERSION = "0.3.0"
MIN_SPEECH_S = 30.0  # plan 1.4: under this, "too short to score"
# Plan 1.4: lowest score wins; ties go to the measured metrics in this order.
TIE_ORDER = ["pause", "rate", "melody", "volume"]

log = logging.getLogger("analysis")


def _optional(module: str, name: str):
    """A function from a metric module that may not exist yet."""
    try:
        return getattr(importlib.import_module(module), name)
    except (ImportError, AttributeError):
        return None


def _run_signal(fn, wav: Path) -> dict:
    if fn is None:
        return {"score": None, "status": "not built yet"}
    try:
        return fn(wav)
    except Exception as e:  # one broken metric shouldn't sink the others
        log.exception("%s failed", fn.__module__)
        return {"score": None, "status": "failed", "error": str(e)[:200]}


def _silences(wav: Path) -> list[tuple[float, float]] | None:
    try:
        return silences(wav)
    except Exception:
        log.exception("silences failed")  # Pause falls back to word gaps
        return None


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


def analyze_wav(wav: Path, transcriber=transcribe) -> dict:
    """Raises TranscribeError if the transcript can't be made (Groq down or out of quota)."""
    melody_fn = _optional("app.metrics.melody", "melody")
    volume_fn = _optional("app.metrics.volume", "volume")
    with ThreadPoolExecutor(max_workers=4) as pool:
        t_future = pool.submit(transcriber, wav)
        melody_future = pool.submit(_run_signal, melody_fn, wav)
        volume_future = pool.submit(_run_signal, volume_fn, wav)
        silences_future = pool.submit(_silences, wav)
        t = t_future.result()
        melody_r, volume_r, quiet = (
            melody_future.result(),
            volume_future.result(),
            silences_future.result(),
        )

    rate_r = rate(t)
    speaking_s = rate_r.get("speaking_s") or 0.0
    result = {
        "analyzer_version": ANALYZER_VERSION,
        "duration_s": round(wav_duration(wav), 2),
        "speaking_s": speaking_s,
        "transcript": _transcript_json(t),
        "word_choice": word_choice(t),
        "checks": volume_r.get("checks", []),
    }
    if speaking_s < MIN_SPEECH_S:
        result.update(too_short=True, metrics={}, weakest=None)
        return result

    metrics = {
        "rate": rate_r,
        "pause": pause(t, quiet),
        "melody": melody_r,
        "volume": volume_r,
    }
    result.update(too_short=False, metrics=metrics, weakest=weakest(metrics))
    return result
