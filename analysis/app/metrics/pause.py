"""Pause (measured), plan 1.4.

Pauses come from silent stretches in the audio (app.metrics.silence). Whisper stretches each
word's timestamps over the silence after it, so word gaps alone miss most pauses (0 to 4 found
on the #16 clips, where the audio had 8 to 25). The words only say what came before each
silence: a sentence or clause end (purposeful) or the middle of a phrase. Without silences,
it falls back to gaps between words.

Score = 5 minus deductions, lowest 0.
"""

from app.transcribe import Transcript, Word

PAUSE_MIN_S = 0.5  # a "long pause"; under this is ordinary speech rhythm (rough estimate)
DEAD_AIR_S = 3.0
# Whisper also stretches words backwards over a silence: a word "starting" this close before a
# silence was really said after it (rough estimate from the #16 clips).
STRETCH_S = 0.15
BOUNDARY_PUNCT = (".", "?", "!", ",", ";", ":")

# (fillers per minute upper bound, deduction): 2 or fewer / 2 to 4 / 4 to 7 / more than 7
FILLER_DEDUCTIONS = [(2, 0), (4, 1), (7, 2)]
FILLER_DEDUCTION_MAX = 3
# (purposeful pauses per minute lower bound, deduction): 4 or more / 2 to 4 / fewer than 2
PURPOSEFUL_DEDUCTIONS = [(4, 0), (2, 1)]
PURPOSEFUL_DEDUCTION_MAX = 2
# Whisper punctuates mostly sentence ends, so many clause-break pauses read as mid-clause: clean
# #16 takes ran 26% to 58% (and the filler-heavy one 20%). Only clearly broken phrasing loses the
# point. Rough estimate.
MID_CLAUSE_SHARE = 0.60
# Hesitation: a pause right after a filler ("um, ... [pause]"), the speaker searching for words.
# Kept out of the mid-clause share and scored on its own. Clean #16 takes had almost none, the
# filler-heavy one about 5 a minute. Rough estimate.
HESITATION_PER_MIN = 2.0
DEAD_AIR_MAX = 2


def _at_boundary(word: Word) -> bool:
    # A gap after a filler ("um, ...") is hesitation, not a chosen pause.
    return not word.filler and word.text.endswith(BOUNDARY_PUNCT)


def _pause(start: float, end: float, i: int, before: Word) -> dict:
    return {
        "start": round(start, 2),
        "end": round(end, 2),
        "after_word": i,
        "purposeful": _at_boundary(before),
        "hesitation": before.filler,
        "dead_air": end - start > DEAD_AIR_S,
    }


def _from_silences(t: Transcript, silences: list[tuple[float, float]]) -> list[dict]:
    first, last = t.words[0].start, t.words[-1].end
    found = []
    for s_start, s_end in silences:
        # Only silence between words: not the lead-in before the first word or after the last.
        start, end = max(s_start, first), min(s_end, last)
        if end - start < PAUSE_MIN_S:
            continue
        # The word said before it: the last one starting before the silence (its end may be
        # stretched over the silence, and the next word's start back over it).
        i = max((k for k, w in enumerate(t.words) if w.start < start - STRETCH_S), default=None)
        if i is None or i == len(t.words) - 1:
            continue
        found.append(_pause(start, end, i, t.words[i]))
    return found


def _from_word_gaps(t: Transcript) -> list[dict]:
    return [
        _pause(a.end, b.start, i, a)
        for i, (a, b) in enumerate(zip(t.words, t.words[1:], strict=False))
        if b.start - a.end >= PAUSE_MIN_S
    ]


def pauses(t: Transcript, silences: list[tuple[float, float]] | None = None) -> list[dict]:
    """Pauses of PAUSE_MIN_S or more: from silences in the audio when given, else word gaps."""
    if not t.words:
        return []
    return _from_silences(t, silences) if silences is not None else _from_word_gaps(t)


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
    hesitation = [p for p in found if p["hesitation"]]
    mid_clause = [p for p in found if not p["purposeful"] and not p["hesitation"]]
    dead_air = [p for p in found if p["dead_air"]]

    fillers_pm = t.filler_count() / minutes
    purposeful_pm = len(purposeful) / minutes
    mid_share = len(mid_clause) / len(found) if found else 0.0
    hesitation_pm = len(hesitation) / minutes

    deductions = {
        "fillers": _filler_deduction(fillers_pm),
        "purposeful": _purposeful_deduction(purposeful_pm),
        "placement": 1 if (mid_share > MID_CLAUSE_SHARE or len(dead_air) > DEAD_AIR_MAX) else 0,
        "hesitation": 1 if hesitation_pm > HESITATION_PER_MIN else 0,
    }
    return {
        "score": max(0, 5 - sum(deductions.values())),
        "fillers": t.filler_count(),
        "fillers_per_min": round(fillers_pm, 1),
        "non_words": t.non_word_count(),  # um, uh...
        "filler_word_counts": t.filler_word_counts(),  # habits only: {"so": 7, "like": 3}
        "filler_words": [i for i, w in enumerate(t.words) if w.filler],
        "purposeful_per_min": round(purposeful_pm, 1),
        "mid_clause_share": round(mid_share, 2),
        "hesitations_per_min": round(hesitation_pm, 1),
        "dead_air": len(dead_air),
        "pauses": found,
        "deductions": deductions,
    }
