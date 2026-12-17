"""Volume (measured, relative only), plan 1.4. Issue #15.

The app can't know how loud you are in the room (mic distance, phone gain), so Volume scores two
things that survive any mic, both from loudness every 10 ms (app.metrics.silence.frame_db):

- End drop: how much quieter the last quarter of each phrase is than the rest of it, averaged.
  Swallowing sentence endings ("trailing off") is the most common volume habit.
- Variety: the spread (SD) of the phrases' average loudness. Some contrast is good, none is flat,
  too much is erratic.

Phrases are the speech between silences of PHRASE_GAP_S or more. Loudness is averaged in the
power domain, so a loud syllable counts for more than a quiet one, as the ear hears it.

Contract with the pipeline (#13): `volume(wav) -> dict` with a "score" key (0 to 10, or None).
Thursday's tonality call uses `Loudness.mean_db(start, end)` per sentence.
All bands are rough estimates from plan 1.4, to be calibrated on real clips.
"""

from dataclasses import dataclass
from pathlib import Path

import numpy as np

from app.metrics.silence import (
    FRAME_S,
    frame_db,
    read_wav,
    separable,
    silent_runs,
    threshold_db,
)

PHRASE_GAP_S = 0.25  # a silence this long ends a phrase (same as Pause's shortest silence)
MIN_PHRASE_S = 0.8  # shorter "phrases" (a lone "yes", a cough) have no ending to judge
MIN_PHRASES = 3  # fewer than this: too little to judge
END_SHARE = 0.25  # "the last quarter of each phrase"

# Score = end drop points (0 to 6) + variety points (0 to 4), out of 10 since #57.
# End drop in dB: (highest drop, points), checked in order; more than 8 dB gets 0.
END_DROP_POINTS = [(1.0, 6), (2.0, 5), (3.0, 4), (4.0, 3), (6.0, 2), (8.0, 1)]
# Phrase variety (SD in dB): (low, high, points), checked in order, narrowest first; else 0.
VARIETY_POINTS = [(3.0, 5.0, 4), (2.0, 6.0, 3), (1.5, 7.5, 2), (1.0, 9.0, 1)]

# Recording checks, not scored.
# Median speech level below this: "move closer to the mic". The plan's -35 fired on 9 of the 10
# #16 clips, which were clean (speech about 20 dB above the room) but quiet, as a mic is with auto
# gain off: good takes sat at -32 to -39 dBFS. Rough estimate.
QUIET_MEDIAN_DBFS = -42.0
CLIP_LEVEL = 0.999  # a sample this close to full scale is clipped
CLIP_SHARE = 0.01  # clipped on more than 1% of samples: "too close to the mic"


def _power_mean_db(db: np.ndarray) -> float:
    return float(10 * np.log10(np.mean(10 ** (db / 10))))


@dataclass
class Loudness:
    """dBFS every 10 ms for a whole clip, plus the speech/silence split."""

    db: np.ndarray
    threshold: float

    def mean_db(self, start: float, end: float) -> float | None:
        """Average loudness of a span in dBFS (speech frames only); None if it's all silence."""
        a, b = int(start / FRAME_S), int(np.ceil(end / FRAME_S))
        span = self.db[max(0, a) : max(0, b)]
        speech = span[span >= self.threshold]
        return round(_power_mean_db(speech), 1) if speech.size else None

    def phrases(self) -> list[tuple[int, int]]:
        """(first, last + 1) frame of each phrase: speech between silences of PHRASE_GAP_S+."""
        gaps = silent_runs(self.db, self.threshold, PHRASE_GAP_S)
        bounds, prev = [], 0
        for s, e in gaps:
            bounds.append((prev, round(s / FRAME_S)))
            prev = round(e / FRAME_S)
        bounds.append((prev, len(self.db)))
        min_frames = int(MIN_PHRASE_S / FRAME_S)
        return [(a, b) for a, b in bounds if b - a >= min_frames]


def loudness(wav: Path) -> tuple[Loudness, np.ndarray]:
    samples, rate = read_wav(wav)
    db = frame_db(samples, rate)
    return Loudness(db, threshold_db(db) if db.size else 0.0), samples


def end_drop_db(db: np.ndarray, thr: float) -> float | None:
    """How much quieter the last quarter of one phrase is than the rest (speech frames only)."""
    cut = len(db) - max(1, int(len(db) * END_SHARE))
    head, tail = db[:cut], db[cut:]
    head = head[head >= thr]
    if not head.size:
        return None
    # The ending is judged on all its frames: an ending that fades into near-silence is exactly
    # what we're measuring, so don't drop its quiet frames. Floor them at the threshold so one
    # dead-silent frame can't dominate.
    return _power_mean_db(head) - _power_mean_db(np.maximum(tail, thr))


def end_drop_points(drop: float) -> int:
    for highest, points in END_DROP_POINTS:
        if drop <= highest:
            return points
    return 0


def variety_points(sd: float) -> int:
    for low, high, points in VARIETY_POINTS:
        if low <= sd <= high:
            return points
    return 0


def recording_checks(loud: Loudness, samples: np.ndarray) -> list[str]:
    notes = []
    speech = loud.db[loud.db >= loud.threshold]
    if speech.size and float(np.median(speech)) < QUIET_MEDIAN_DBFS:
        notes.append("move closer to the mic")
    if samples.size and float(np.mean(np.abs(samples) >= CLIP_LEVEL)) > CLIP_SHARE:
        notes.append("too close to the mic")
    return notes


def volume(wav: Path, measured: tuple[Loudness, np.ndarray] | None = None) -> dict:
    """{"score", "end_drop_db", "variety_db", "phrases", "median_dbfs", "checks"} or score None.

    `measured` (from loudness()) lets the pipeline share the loudness with Tonality."""
    loud, samples = measured if measured is not None else loudness(wav)
    checks = recording_checks(loud, samples)
    # In a noisy room (speech too close to the room's level) phrase ends can't be found, and
    # "too few phrases" would blame the speaker. Same test Pause uses via silences().
    if not separable(loud.db):
        return {"score": None, "status": "too noisy to judge", "checks": checks}
    phrases = loud.phrases()
    if len(phrases) < MIN_PHRASES:
        return {"score": None, "status": "too few phrases", "checks": checks}

    drops = [d for a, b in phrases if (d := end_drop_db(loud.db[a:b], loud.threshold)) is not None]
    levels = [
        _power_mean_db(seg[seg >= loud.threshold]) for a, b in phrases if (seg := loud.db[a:b]).size
    ]
    drop = float(np.mean(drops))
    sd = float(np.std(levels))
    speech = loud.db[loud.db >= loud.threshold]
    return {
        "score": end_drop_points(drop) + variety_points(sd),
        "end_drop_db": round(drop, 1),
        "variety_db": round(sd, 1),
        "phrases": len(phrases),
        "median_dbfs": round(float(np.median(speech)), 1),
        "checks": checks,
    }
