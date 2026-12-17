"""Pause (measured), plan 1.4.

Pauses come from silent stretches in the audio (app.metrics.silence). Whisper stretches each
word's timestamps over the silence after it, so word gaps alone miss most pauses (0 to 4 found
on the #16 clips, where the audio had 8 to 25). The words only say what came before each
silence: a sentence or clause end (purposeful) or the middle of a phrase. Without silences,
it falls back to gaps between words.

Score = 5 minus deductions, lowest 0.
"""

from app.transcribe import Transcript, Word

PAUSE_MIN_S = 0.8  # a pause a listener notices: picked by ear on a real take (0.73 s was rhythm, 0.81 s a pause)
# A gap right after a filler ("um, ...") counts from here: it's the speaker searching, and that
# reads as hesitation well before it would as a chosen pause. Filler-heavy #16 take: 4.4 a minute
# at 0.5 s, none at 0.8 s.
HESITATION_MIN_S = 0.5
DEAD_AIR_S = 3.0
# Whisper also stretches words backwards over a silence: a word "starting" this close before a
# silence was really said after it (rough estimate from the #16 clips).
STRETCH_S = 0.15
# A word takes at least this long to say: about 40 ms a letter, never under 0.1 s. A word that
# starts later than this before a silence wasn't finished before it ("more and more ... boring.",
# where Whisper starts "boring." 0.09 s before the silence). Rough estimate from a real take.
SAY_S_PER_LETTER = 0.04
SAY_MIN_S = 0.10
BOUNDARY_PUNCT = (".", "?", "!", ",", ";", ":")

# Score = 10 minus deductions (#57; was 5). A 10 needs at most 1 filler a minute, 2.5 or more
# purposeful pauses a minute, and no misplaced pauses or hesitation.
SCORE_MAX = 10
# (fillers per minute upper bound, deduction): 1 or fewer / 1 to 2 / 2 to 4 / 4 to 7 / more than 7
FILLER_DEDUCTIONS = [(1, 0), (2, 1), (4, 3), (7, 5)]
FILLER_DEDUCTION_MAX = 6
# (purposeful pauses per minute lower bound, deduction): 2.5 or more / 1.8 to 2.5 / 1.2 to 1.8 /
# under 1.2.
# At the 0.8 s cutoff clean takes run 3.4 to 9.4 a minute (#16 clips and a real take); the
# fast read with almost no pauses 0 to 0.9. Rough estimate.
PURPOSEFUL_DEDUCTIONS = [(2.5, 0), (1.8, 1), (1.2, 2)]
PURPOSEFUL_DEDUCTION_MAX = 4
# Whisper punctuates mostly sentence ends, so many clause-break pauses read as mid-clause: clean
# #16 takes ran 26% to 58% (and the filler-heavy one 20%). Only clearly broken phrasing loses the
# point. Rough estimate.
MID_CLAUSE_SHARE = 0.60
# The share means nothing on a handful of pauses: 2 pauses, 2 mid-phrase is 100%.
PLACEMENT_MIN_PAUSES = 4
# Hesitation: a pause right after a filler ("um, ... [pause]"), the speaker searching for words.
# Kept out of the mid-clause share and scored on its own. Clean #16 takes had almost none, the
# filler-heavy one about 5 a minute. Rough estimate.
HESITATION_PER_MIN = 2.0
DEAD_AIR_MAX = 2
PLACEMENT_DEDUCTION = 2
HESITATION_DEDUCTION = 2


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
        if end - start < HESITATION_MIN_S:
            continue
        # The word said before it: the last one starting before the silence (its end may be
        # stretched over the silence, and the next word's start back over it).
        i = max((k for k, w in enumerate(t.words) if w.start < start - STRETCH_S), default=None)
        if i is None or i == len(t.words) - 1:
            continue
        i = _snap_to_boundary(t.words, i, start, end)
        if _long_enough(end - start, t.words[i]):
            found.append(_pause(start, end, i, t.words[i]))
    return found


def _long_enough(length: float, before: Word) -> bool:
    return length >= (HESITATION_MIN_S if before.filler else PAUSE_MIN_S)


def _snap_to_boundary(words: list[Word], i: int, start: float, end: float) -> int:
    """Move a pause one word over when the sentence or clause really ends there.

    Whisper stretches words across a silence, so "And I mean it. [pause] I" can read as a pause
    after "mean" (the short "it." starts within STRETCH_S of the silence), and "first-hand. The
    [pause] first" as one after "The" (stretched back over it). Of 11 mid-phrase pauses on a real
    take, 6 were these. The neighbour wins only if it ends a clause, was said before the silence
    began, and the word after it runs past the silence's end."""
    # A pause right after a filler is hesitation wherever Whisper stretched the filler: never moved.
    if _at_boundary(words[i]) or words[i].filler:
        return i
    for j in (i + 1, i - 1):
        if not 0 <= j < len(words) - 1 or not _at_boundary(words[j]):
            continue
        letters = sum(c.isalpha() for c in words[j].text)
        said_by = words[j].start + max(SAY_MIN_S, SAY_S_PER_LETTER * letters)
        if said_by <= start and words[j + 1].end >= end:
            return j
    return i


def _from_word_gaps(t: Transcript) -> list[dict]:
    return [
        _pause(a.end, b.start, i, a)
        for i, (a, b) in enumerate(zip(t.words, t.words[1:], strict=False))
        if _long_enough(b.start - a.end, a)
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

    # Rounded as saved and shown, so the deductions match the card and a re-score (#57).
    fillers_pm = round(t.filler_count() / minutes, 1)
    purposeful_pm = round(len(purposeful) / minutes, 1)
    mid_share = len(mid_clause) / len(found) if found else 0.0
    hesitation_pm = len(hesitation) / minutes

    deductions = {
        "fillers": _filler_deduction(fillers_pm),
        "purposeful": _purposeful_deduction(purposeful_pm),
        "placement": PLACEMENT_DEDUCTION
        if (mid_share > MID_CLAUSE_SHARE and len(found) >= PLACEMENT_MIN_PAUSES)
        or len(dead_air) > DEAD_AIR_MAX
        else 0,
        "hesitation": HESITATION_DEDUCTION if hesitation_pm > HESITATION_PER_MIN else 0,
    }
    return {
        "score": max(0, SCORE_MAX - sum(deductions.values())),
        "fillers": t.filler_count(),
        "fillers_per_min": fillers_pm,
        "non_words": t.non_word_count(),  # um, uh...
        "filler_word_counts": t.filler_word_counts(),  # habits only: {"so": 7, "like": 3}
        "filler_words": [i for i, w in enumerate(t.words) if w.filler],
        "purposeful_per_min": purposeful_pm,
        "mid_clause_share": round(mid_share, 2),
        "hesitations_per_min": round(hesitation_pm, 1),
        "dead_air": len(dead_air),
        "pauses": found,
        "deductions": deductions,
    }
