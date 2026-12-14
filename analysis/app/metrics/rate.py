"""Rate of speech (measured), plan 1.4.

Words per minute = spoken words (fillers excluded) / minutes from the first word to the last.
Pauses count as time: listeners hear them as part of your pace.
"""

from app.transcribe import Transcript

# Score 5 to 1: (lowest wpm, highest wpm). Anything outside the 1 band scores 0.
# Rough estimate for Indian English (plan 1.4): calibrate with the agree/disagree taps.
BANDS = {5: (130, 165), 4: (120, 180), 3: (110, 195), 2: (95, 210), 1: (80, 230)}
WINDOW_S = 15.0
MIN_WINDOW_S = 5.0  # a last window shorter than this is dropped from the pace line


def score_for(wpm: float) -> int:
    for score in (5, 4, 3, 2, 1):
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

    return {
        "score": score_for(wpm),
        "wpm": round(wpm),
        "words": len(spoken),
        "speaking_s": round(span, 1),
        "windows": windows,
    }
