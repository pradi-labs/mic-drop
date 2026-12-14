"""Word choice card (measured, not scored), plan 1.4.

Counted from the transcript in code, no LLM call. Every list returns the indices of the words
it matched, so the scorecard can highlight them in the transcript.
"""

from collections import Counter

from app.transcribe import Transcript

MATTR_WINDOW = 50
OVERUSED_PER_MIN = 3.0
OVERUSED_TOP = 3

_FUNCTION_TEXT = """a an the and or but if then than so as of to in on at by for with from into onto about
    over under up down out off is am are was were be been being do does did done have has had
    having will would shall should can could may might must i me my mine we us our ours you your
    yours he him his she her hers it its they them their theirs this that these those there here
    what which who whom whose when where why how not no yes all any some each every both either
    neither one ones also too just only own same such get got go going went s t d ll
    m re ve let lets im its dont didnt cant wont isnt wasnt arent werent ive id youre theyre
    thats theres whats"""
FUNCTION_WORDS = set(_FUNCTION_TEXT.split())
# Not function words on purpose: "very" and "really" are typical overused words (plan 1.4).
# "just" is a function word here because it's counted as a hedge instead.

VAGUE = [
    ("stuff",), ("things",), ("thing",), ("something",), ("somehow",), ("whatever",),
    ("kind", "of"), ("sort", "of"), ("a", "lot"), ("lots",), ("and", "all"), ("etc",),
]  # fmt: skip
HEDGES = [
    ("i", "think"), ("maybe",), ("probably",), ("i", "guess"), ("i", "feel", "like"),
    ("just",), ("perhaps",), ("i", "suppose"),
]  # fmt: skip


def _norm(t: Transcript) -> list[str]:
    return [w.norm.replace("'", "") for w in t.words]


def _match(tokens: list[str], phrases: list[tuple[str, ...]]) -> list[dict]:
    """Non-overlapping matches, longest phrase first: [{"text", "words": [indices]}]."""
    by_len = sorted(phrases, key=len, reverse=True)
    used: set[int] = set()
    found = []
    for i in range(len(tokens)):
        for p in by_len:
            idx = list(range(i, i + len(p)))
            if tuple(tokens[i : i + len(p)]) == p and not used.intersection(idx):
                used.update(idx)
                found.append({"text": " ".join(p), "words": idx})
                break
    return found


def _grouped(matches: list[dict]) -> list[dict]:
    counts = Counter(m["text"] for m in matches)
    return [
        {
            "text": text,
            "count": n,
            "words": [i for m in matches if m["text"] == text for i in m["words"]],
        }
        for text, n in counts.most_common()
    ]


def _mattr(tokens: list[str]) -> float | None:
    if not tokens:
        return None
    if len(tokens) <= MATTR_WINDOW:
        return len(set(tokens)) / len(tokens)
    ratios = [
        len(set(tokens[i : i + MATTR_WINDOW])) / MATTR_WINDOW
        for i in range(len(tokens) - MATTR_WINDOW + 1)
    ]
    return sum(ratios) / len(ratios)


def word_choice(t: Transcript) -> dict:
    if not t.words:
        return {"words": 0}
    minutes = max(t.words[-1].end - t.words[0].start, 1e-6) / 60
    tokens = _norm(t)
    content = [
        (i, tok)
        for i, (tok, w) in enumerate(zip(tokens, t.words, strict=True))
        if tok and not w.filler and tok not in FUNCTION_WORDS
    ]

    counts = Counter(tok for _, tok in content)
    overused = [
        {
            "text": tok,
            "count": n,
            "per_min": round(n / minutes, 1),
            "words": [i for i, x in content if x == tok],
        }
        for tok, n in counts.most_common()
        if n / minutes >= OVERUSED_PER_MIN and n >= 2
    ][:OVERUSED_TOP]

    vague = _grouped(_match(tokens, VAGUE))
    hedges = _grouped(_match(tokens, HEDGES))
    hedge_count = sum(h["count"] for h in hedges)
    variety = _mattr([tok for _, tok in content])
    return {
        "words": len(t.spoken_words()),
        "variety": round(variety, 2) if variety is not None else None,
        "overused": overused,
        "vague": vague,
        "vague_count": sum(v["count"] for v in vague),
        "hedges": hedges,
        "hedges_per_min": round(hedge_count / minutes, 1),
    }
