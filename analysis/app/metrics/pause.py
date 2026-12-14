"""Pause (measured), plan 1.4.

Pauses come from the gaps between Whisper's word timestamps. Once #15's silences() lands, pass
its silent stretches in and a gap only counts if real silence covers most of it (Whisper's word
edges are loose).

Score = 5 minus deductions, lowest 0.
"""

from app.transcribe import Transcript, Word

PAUSE_MIN_S = 0.5  # a "long pause"; under this is ordinary speech rhythm (rough estimate)
DEAD_AIR_S = 3.0
BOUNDARY_PUNCT = (".", "?", "!", ",", ";", ":")
SILENCE_COVER = 0.5  # with silences given, at least this share of the gap must be silent

# (fillers per minute upper bound, deduction): 2 or fewer / 2 to 4 / 4 to 7 / more than 7
FILLER_DEDUCTIONS = [(2, 0), (4, 1), (7, 2)]
FILLER_DEDUCTION_MAX = 3
# (purposeful pauses per minute lower bound, deduction): 4 or more / 2 to 4 / fewer than 2
PURPOSEFUL_DEDUCTIONS = [(4, 0), (2, 1)]
PURPOSEFUL_DEDUCTION_MAX = 2
MID_CLAUSE_SHARE = 0.30
DEAD_AIR_MAX = 2


def _at_boundary(word: Word) -> bool:
    # A gap after a filler ("um, ...") is hesitation, not a chosen pause.
    return not word.filler and word.text.endswith(BOUNDARY_PUNCT)


def _silent_share(start: float, end: float, silences: list[tuple[float, float]]) -> float:
    covered = sum(max(0.0, min(end, s_end) - max(start, s_start)) for s_start, s_end in silences)
    return covered / max(end - start, 1e-6)


def pauses(t: Transcript, silences: list[tuple[float, float]] | None = None) -> list[dict]:
    """Every gap of PAUSE_MIN_S or more between consecutive words."""
    found = []
    for i, (a, b) in enumerate(zip(t.words, t.words[1:], strict=False)):
        start, end = a.end, b.start
        if end - start < PAUSE_MIN_S:
            continue
        if silences is not None and _silent_share(start, end, silences) < SILENCE_COVER:
            continue
        found.append(
            {
                "start": round(start, 2),
                "end": round(end, 2),
                "after_word": i,
                "purposeful": _at_boundary(a),
                "dead_air": end - start > DEAD_AIR_S,
            }
        )
    return found


def _filler_deduction(per_min: float) -> int:
    for bound, deduction in FILLER_DEDUCTIONS:
        if per_min <= bound:
            return deduction
    return FILLER_DEDUCTION_MAX


def _purposeful_deduction(per_min: float) -> int:
    for bound, deduction in PURPOSEFUL_DEDUCTIONS:
        if per_min >= bound:
            return deduction
    return PURPOSEFUL_DEDUCTION_MAX


def pause(t: Transcript, silences: list[tuple[float, float]] | None = None) -> dict:
    if not t.words:
        return {"score": None}
    minutes = max(t.words[-1].end - t.words[0].start, 1e-6) / 60
    found = pauses(t, silences)
    purposeful = [p for p in found if p["purposeful"]]
    mid_clause = [p for p in found if not p["purposeful"]]
    dead_air = [p for p in found if p["dead_air"]]

    fillers_pm = t.filler_count() / minutes
    purposeful_pm = len(purposeful) / minutes
    mid_share = len(mid_clause) / len(found) if found else 0.0

    deductions = {
        "fillers": _filler_deduction(fillers_pm),
        "purposeful": _purposeful_deduction(purposeful_pm),
        "placement": 1 if (mid_share > MID_CLAUSE_SHARE or len(dead_air) > DEAD_AIR_MAX) else 0,
    }
    return {
        "score": max(0, 5 - sum(deductions.values())),
        "fillers": t.filler_count(),
        "fillers_per_min": round(fillers_pm, 1),
        "filler_words": [i for i, w in enumerate(t.words) if w.filler],
        "purposeful_per_min": round(purposeful_pm, 1),
        "mid_clause_share": round(mid_share, 2),
        "dead_air": len(dead_air),
        "pauses": found,
        "deductions": deductions,
    }
