"""Transcript with word timestamps from Groq Whisper, and filler marking (#11, plan 1.3 step 6a).

Env: GROQ_API_KEY (the mic-drop-analysis Vercel project only; never in web/ or git).
"""

import os
import re
from dataclasses import dataclass, field
from pathlib import Path

import httpx

GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
MODEL = "whisper-large-v3-turbo"
# Whisper tends to drop "um" and "uh". A prompt that already contains fillers makes it keep more
# of them (plan 1.4, Pause). It can also make it invent some: #16 checks this by hand.
PROMPT = "Umm, so, uh, I was like, you know, thinking... hmm, basically, I mean, achha, toh."
TIMEOUT_S = 45.0

# Plan 1.4, Pause.
FILLER_WORDS = {
    "um", "umm", "ummm", "uh", "uhh", "er", "erm", "ah", "ahh", "hmm", "hmmm", "mm",
    "basically", "actually", "na", "matlab", "toh", "achha", "acha",
}  # fmt: skip
# Also real words ("so big", "I like it"): fillers only when a comma, a pause or another
# filler follows them ("So, um...", "it was, like, huge"). Plan 1.4 counted them every time;
# a test run showed "so the jump did not feel so big" scoring as 2 fillers.
CONTEXT_FILLERS = {"so", "like"}
CONTEXT_PAUSE_S = 0.3
FILLER_PHRASES = [("you", "know"), ("i", "mean")]


class TranscribeError(Exception):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


@dataclass
class Word:
    text: str  # as Whisper wrote it, punctuation included ("so,")
    start: float
    end: float
    filler: bool = False
    filler_group: int | None = None  # "you know" = 2 words, 1 filler: both share a group

    @property
    def norm(self) -> str:
        return normalize(self.text)


@dataclass
class Transcript:
    text: str
    words: list[Word]
    segments: list[dict] = field(default_factory=list)

    def filler_count(self) -> int:
        return len({w.filler_group for w in self.words if w.filler})

    def spoken_words(self) -> list[Word]:
        return [w for w in self.words if not w.filler]


def normalize(token: str) -> str:
    return re.sub(r"[^\w']", "", token.lower())


def mark_fillers(words: list[Word]) -> None:
    group = 0
    i = 0
    while i < len(words):
        pair = (words[i].norm, words[i + 1].norm) if i + 1 < len(words) else None
        if pair in FILLER_PHRASES:
            for w in words[i : i + 2]:
                w.filler, w.filler_group = True, group
            group += 1
            i += 2
            continue
        if words[i].norm in FILLER_WORDS or _context_filler(words, i):
            words[i].filler, words[i].filler_group = True, group
            group += 1
        i += 1


def _context_filler(words: list[Word], i: int) -> bool:
    w = words[i]
    if w.norm not in CONTEXT_FILLERS:
        return False
    if w.text.endswith((",", "...", "\u2026")):
        return True
    if i + 1 == len(words):
        return False
    nxt = words[i + 1]
    return nxt.start - w.end >= CONTEXT_PAUSE_S or nxt.norm in FILLER_WORDS


def parse_response(data: dict) -> Transcript:
    """Groq's verbose_json: {text, words: [{word, start, end}], segments: [...]}."""
    words = []
    for item in data.get("words") or []:
        text = (item.get("word") or item.get("text") or "").strip()
        if text:
            words.append(Word(text=text, start=float(item["start"]), end=float(item["end"])))
    mark_fillers(words)
    return Transcript(
        text=(data.get("text") or "").strip(), words=words, segments=data.get("segments") or []
    )


def transcribe(
    wav: Path, api_key: str | None = None, client: httpx.Client | None = None
) -> Transcript:
    key = api_key or os.environ.get("GROQ_API_KEY", "")
    if not key:
        raise TranscribeError("GROQ_API_KEY is not set")
    http = client or httpx.Client(timeout=TIMEOUT_S)
    form = {
        "model": MODEL,
        "language": "en",
        "prompt": PROMPT,
        "response_format": "verbose_json",
        "temperature": "0",
        "timestamp_granularities[]": ["word", "segment"],
    }
    try:
        with wav.open("rb") as f:
            r = http.post(
                GROQ_URL,
                headers={"Authorization": f"Bearer {key}"},
                data=form,
                files={"file": (wav.name, f, "audio/wav")},
            )
    except httpx.TimeoutException as e:
        raise TranscribeError("Transcription took too long. Try again.") from e
    except httpx.HTTPError as e:
        raise TranscribeError("Couldn't reach the transcription service.") from e
    finally:
        if client is None:
            http.close()  # ours, not the caller's: don't leak a connection pool per call
    if r.status_code == 429:
        wait = r.headers.get("retry-after")
        hint = f" Try again in {wait} s." if wait else " Try again later."
        raise TranscribeError("The free transcription limit is used up for now." + hint, 429)
    if r.is_error:
        raise TranscribeError(f"Transcription failed ({r.status_code}).", r.status_code)
    return parse_response(r.json())


def main() -> None:
    """python -m app.transcribe clip.m4a: transcript with [fillers] marked, plus the Rate score.
    Needs GROQ_API_KEY in the environment. Used for the filler hand-check (#16)."""
    import json
    import sys
    import tempfile

    from app.audio import to_wav
    from app.metrics.rate import rate

    if len(sys.argv) != 2:
        sys.exit("usage: python -m app.transcribe <audio file>")
    with tempfile.TemporaryDirectory() as d:
        wav = Path(d) / "audio.wav"
        to_wav(Path(sys.argv[1]), wav)
        try:
            t = transcribe(wav)
        except TranscribeError as e:
            sys.exit(f"error: {e}")
    print(" ".join(f"[{w.text}]" if w.filler else w.text for w in t.words))
    print(f"\nfillers: {t.filler_count()}")
    print("rate:", json.dumps(rate(t)))


if __name__ == "__main__":
    main()
