"""R5 Rush and Land (#134): how fast each story card was spoken.

The app shows a story on eight cards, one at a time, and saves `recordings.marks`: {"taps": when
each "Next" was tapped, in seconds, "words": how many words each card has}. The transcript has a
time for every word, so each word goes on the card that was showing when it was said.

When the voice wasn't picked up, the taps time the story instead, as round 1 does on the phone.
Those paces are only shown: a take nobody was heard on can't pass (exercises.rush_and_land).
"""

MIN_WORDS = 5  # fewer than this and a card's pace is mostly luck
# Fewer heard words a minute than this, over the whole take: the mic missed the voice. Not a share
# of the card's words: people may tell it shorter in their own style. A guess, to tune.
MIN_HEARD_WPM = 40
MAX_TAP_WPM = 250  # faster than this was tapped through, not told


def card_paces(words: list[dict], marks: list[float], count: int) -> list[dict]:
    """[{"words", "seconds", "wpm"}] for each of `count` cards. wpm is None with too few words.

    `words` are the transcript's ({"start", "end", "filler"}). A card runs from its first word to
    its last, so pauses inside it count, and reading the next question doesn't. Fillers aren't
    counted as words, as in the Rate score, but the time they take is. Cards never reached come
    back empty."""
    cuts = [*marks[: count - 1]]
    on: list[list[dict]] = [[] for _ in range(count)]
    for w in words:
        middle = (w["start"] + w["end"]) / 2
        on[sum(1 for c in cuts if middle >= c)].append(w)
    out = []
    for mine in on:
        said = sum(1 for w in mine if not w.get("filler"))
        seconds = mine[-1]["end"] - mine[0]["start"] if mine else 0.0
        ok = said >= MIN_WORDS and seconds > 0
        out.append({"words": said, "seconds": round(seconds, 1),
                    "wpm": round(said / (seconds / 60)) if ok else None})  # fmt: skip
    return out


def tap_paces(taps: list[float], words: list[int], duration_s: float) -> list[dict]:
    """The same rows from the taps alone: each card's words over the time it was showing."""
    edges = [0.0, *taps[: len(words) - 1], duration_s]
    out = []
    for i, n in enumerate(words):
        seconds = edges[i + 1] - edges[i] if i + 1 < len(edges) else 0.0
        wpm = round(n / (seconds / 60)) if seconds > 0 else None
        ok = wpm is not None and wpm <= MAX_TAP_WPM
        out.append({"words": n, "seconds": round(seconds, 1), "wpm": wpm if ok else None})
    return out


def read_cards(heard: list[dict], marks: object, count: int, duration_s: float) -> dict:
    """{"cards", "timed_by"}: by the voice, or by the taps when too little of it was heard."""
    known = valid_marks(marks, count)
    if known is None:
        return {"cards": None, "timed_by": None}
    taps, words = known
    cards = card_paces(heard, taps, count)
    if sum(c["words"] for c in cards) >= MIN_HEARD_WPM * duration_s / 60:
        return {"cards": cards, "timed_by": "voice"}
    return {"cards": tap_paces(taps, words, duration_s), "timed_by": "taps"}


def _numbers(xs: object) -> bool:
    return isinstance(xs, list) and all(
        isinstance(x, int | float) and not isinstance(x, bool) and x >= 0 for x in xs
    )


def valid_marks(marks: object, count: int) -> tuple[list[float], list[int]] | None:
    """(taps, words), or None when they can't be trusted: the browser writes them."""
    if not isinstance(marks, dict):
        return None
    taps, words = marks.get("taps"), marks.get("words")
    if not _numbers(taps) or not taps or taps != sorted(taps):
        return None
    if not _numbers(words) or len(words) != count or not all(words):
        return None
    return [float(t) for t in taps], [int(w) for w in words]
