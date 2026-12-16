"""Rate of speech (measured), plan 1.4.

Words per minute = spoken words (fillers excluded) / minutes from the first word to the last.
Pauses count as time: listeners hear them as part of your pace.
"""

from app.transcribe import Transcript

# Score 10 to 1: (lowest wpm, highest wpm). Anything outside the 1 band scores 0. Out of 10 since
# #57: a 10 needs a near-ideal pace, so a good take lands at 7 or 8.
# Rough estimate for Indian English (plan 1.4): calibrate with the agree/disagree taps.
BANDS = {
    10: (145, 155),
    9: (140, 160),
    8: (130, 165),
    7: (120, 175),
    6: (115, 185),
    5: (110, 195),
    4: (100, 205),
    3: (95, 215),
    2: (85, 225),
    1: (80, 230),
}
WINDOW_S = 15.0
MIN_WINDOW_S = 5.0  # a last window shorter than this is dropped from the pace line


def score_for(wpm: float) -> int:
    for score in sorted(BANDS, reverse=True):
        low, high = BANDS[score]
        if low <= wpm <= high:
            return score
    return 0


def rate(t: Transcript) -> dict:
    """{"score", "wpm", "words", "speaking_s", "windows": [{"start", "wpm"}]} or score None."""
    if not t.words:
        return {"score": None, "wpm": None, "words": 0, "speaking_s": 0.0, "windows": []}
    first, last = t.words[0].start, t.words[-1].end
    span = max(last - first, 1e-6)
    spoken = t.spoken_words()
    wpm = len(spoken) / (span / 60)

    windows = []
    start = first
    while start < last:
        end = min(start + WINDOW_S, last)
        length = end - start
        if length >= MIN_WINDOW_S:
            n = sum(1 for w in spoken if start <= w.start < end)
            windows.append({"start": round(start - first, 1), "wpm": round(n / (length / 60))})
        start += WINDOW_S

    # Score the number the card shows (and the re-score reads), so "145 words/min" never gets a 9.
    shown = round(wpm)
    return {
        "score": score_for(shown),
        "wpm": shown,
        "words": len(spoken),
        "speaking_s": round(span, 1),
        "windows": windows,
    }
