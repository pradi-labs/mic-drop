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
from app.exercises import NO_WORDS, REPEATS
from app.metrics.melody import MIN_VOICED_S, melody, pitch_track
from app.metrics.pause import pause
from app.metrics.rate import rate
from app.metrics.silence import silences
from app.metrics.tonality import features as sentence_features
from app.metrics.tonality import tonality
from app.metrics.volume import loudness, volume
from app.metrics.words import word_choice
from app.repeats import hear_all, pace
from app.transcribe import NON_WORD, Transcript, transcribe

ANALYZER_VERSION = "0.8.0"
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


def analyze_wav(
    wav: Path, transcriber=transcribe, context: dict | None = None, exercise: str | None = None
) -> dict:
    """Raises TranscribeError if the transcript can't be made (Groq down or out of quota).

    `context`: {"prompt": the prompt's text, "five_words": [...]} for the Tonality judge.
    `exercise`: the exercise's check_type, for an exercise take (see analyze_exercise)."""
    if exercise is not None:
        return analyze_exercise(wav, exercise, transcriber)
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


def analyze_exercise(wav: Path, check_type: str, transcriber=transcribe) -> dict:
    """An exercise take (#40): the measured numbers its check reads, no scores.

    No Tonality judge (it would spend the free Groq quota, plan 1.8) and no too-short rule: an
    exercise is as long as it is. A check that needs no words (the M1 siren, hummed on "ng") skips
    the transcript too, and tracks pitch as a sung glide."""
    timings: dict[str, float] = {}

    def timed(name, fn, *args, **kwargs):
        t0 = time.perf_counter()
        try:
            return fn(*args, **kwargs)
        finally:
            timings[name] = round(time.perf_counter() - t0, 2)

    words = check_type not in NO_WORDS
    with ThreadPoolExecutor(max_workers=4) as pool:
        t_future = pool.submit(timed, "transcribe", transcriber, wav) if words else None
        track_future = pool.submit(timed, "pitch", _safe, pitch_track, wav, glide=not words)
        loud_future = pool.submit(timed, "loudness", _safe, loudness, wav)
        silences_future = pool.submit(timed, "silences", _safe, silences, wav)
        t = t_future.result() if t_future is not None else Transcript(text="", words=[])
        track, measured, quiet = (
            track_future.result(),
            loud_future.result(),
            silences_future.result(),
        )

    if check_type in REPEATS:
        t = timed("repeats", hear_all, wav, t, quiet, transcriber)
    measures = exercise_measures(t, track, measured, quiet, wav)
    if check_type in REPEATS:
        measures["wpm"] = pace(t)
    return {
        "analyzer_version": ANALYZER_VERSION,
        "duration_s": round(wav_duration(wav), 2),
        "transcript": _transcript_json(t),
        "checks": measures.pop("checks"),
        "exercise": {"check_type": check_type, "measures": measures},
        "timings_s": timings,
    }


def exercise_measures(t: Transcript, track, measured, quiet, wav: Path) -> dict:
    """Every number an exercise check reads (app.exercises), from the shared measurements."""
    out: dict = {"checks": []}
    if t.words:
        r = rate(t)
        p = pause(t, quiet)
        out.update(wpm=r["wpm"], words=r["words"], speaking_s=r["speaking_s"],
                   fillers=p["fillers"], fillers_per_min=p["fillers_per_min"],
                   heard=" ".join(w.text for w in t.words if w.kind != NON_WORD))  # fmt: skip
        loud = measured[0] if measured is not None else None
        sents = _safe(sentence_features, t, track, loud)
        if sents:
            out["endings"] = [{"text": s["text"], "question": s["question"],
                               "end_st": s["end_st"]} for s in sents["sentences"]]  # fmt: skip
    if track is not None and track.voiced_s >= MIN_VOICED_S:
        out.update({f"pitch_p{q}": round(track.percentile(q), 2) for q in (10, 90)})
        out["voiced_s"] = round(track.voiced_s, 1)
    if measured is not None:
        v = _scored(volume, wav, measured)
        out.update(end_drop_db=v.get("end_drop_db"), phrases=v.get("phrases"),
                   checks=v.get("checks", []))  # fmt: skip
    return out


def _failed(what: str) -> dict:
    return {"score": None, "status": "failed", "error": f"couldn't measure {what}"}
