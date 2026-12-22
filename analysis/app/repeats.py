"""The same line said several times in one take (A1, the tongue twister).

Whisper writes a repeated line down once and stops there, however long the take goes on: three
clear goes came back as one, 33% of the words. So listen again from where the transcript stopped,
until no speech is left, and join the parts into one transcript.
"""

import re
import tempfile
import wave
from dataclasses import replace
from pathlib import Path

from app.audio import wav_duration
from app.transcribe import Transcript, Word

MIN_SPEECH_S = 0.8  # less sound than this left is a breath or the tap to stop, not another go
MAX_PARTS = 6  # requests a take can use: 3 goes, and room for a few cut short
NEAR_S = 0.4  # word times are this rough: a pause starting this close to the end is after it
LEAD_S = 0.1  # silence kept before the next word, so its first sound isn't cut
BREAK_S = 0.5  # a gap this long between words is a breath between goes, not slow speech


def _speech_after(start: float, end: float, quiet: list[tuple[float, float]]) -> float:
    """Seconds between start and end that aren't silent."""
    silent = sum(max(0.0, min(b, end) - max(a, start)) for a, b in quiet)
    return end - start - silent


def _next_start(heard_to: float, quiet: list[tuple[float, float]]) -> float:
    """Where to listen from: the end of the pause around heard_to, or heard_to if there's none."""
    for a, b in quiet:
        if a - NEAR_S <= heard_to < b:
            return max(heard_to, b - LEAD_S)
    return heard_to


def _cut(src: Path, dst: Path, start: float) -> None:
    with wave.open(str(src), "rb") as r, wave.open(str(dst), "wb") as w:
        w.setparams(r.getparams())
        r.setpos(min(r.getnframes(), int(start * r.getframerate())))
        w.writeframes(r.readframes(r.getnframes()))


def hear_all(wav: Path, first: Transcript, quiet, transcriber) -> Transcript:
    """`first` is the whole take's transcript; `quiet` its silences, None if they can't be told."""
    if not first.words:
        return first
    quiet, length = quiet or [], wav_duration(wav)
    words: list[Word] = list(first.words)
    texts = [first.text]
    with tempfile.TemporaryDirectory() as d:
        for n in range(1, MAX_PARTS):
            start = _next_start(words[-1].end, quiet)
            if _speech_after(start, length, quiet) < MIN_SPEECH_S:
                break
            part = Path(d) / f"part{n}.wav"
            _cut(wav, part, start)
            t = transcriber(part)
            if not re.search(r"\w", t.text) or not t.words or t.words[-1].end <= 0:
                break  # nothing, or "..." for a noise
            words += [replace(w, start=w.start + start, end=w.end + start) for w in t.words]
            texts.append(t.text)
    return Transcript(text=" ".join(texts), words=words, segments=first.segments)


def pace(t: Transcript) -> int | None:
    """Words a minute while speaking: the breaths between goes don't count as slow."""
    if not t.words:
        return None
    span = t.words[-1].end - t.words[0].start
    gaps = [b.start - a.end for a, b in zip(t.words, t.words[1:], strict=False)]
    speaking = max(span - sum(g for g in gaps if g >= BREAK_S), 1e-6)
    return round(len(t.spoken_words()) / (speaking / 60))
