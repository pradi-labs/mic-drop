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

# Plan 1.4, Pause. Two kinds of filler, kept apart because they need different rules.
#
# Non-words: hesitation sounds that are never real words. Every one counts.
NON_WORDS = {
    "um", "umm", "ummm", "uh", "uhh", "er", "erm", "ah", "ahh", "hmm", "hmmm", "mm",
}  # fmt: skip
#
# Filler words: real words a speaker leans on that add no meaning to the sentence. One "so," is
# normal speech; the same crutch again and again is the habit we score. So a filler word counts
# only once it's used as filler FILLER_REPEAT_MIN or more times in one take (rough estimate,
# calibrate on more takes). The lists below are THE filler-word list: add a word when
# hand-checks show people using it as filler, and say which rule it needs.
FILLER_REPEAT_MIN = 3
# Filler in any position.
FILLER_WORDS = {"basically", "actually", "literally", "na", "matlab", "toh", "achha", "acha"}
# Also ordinary words ("so big", "I like it", "the right moment", "it's okay"): filler only
# when a comma, question mark, pause or another filler follows them ("So, um...", "it was,
# like, huge", "...figured out, right?", "Okay, so"). The #16 hand-check found "right" (9 times
# across 10 clips) and "okay" (9 times in one) used this way.
CONTEXT_FILLERS = {"so", "like", "right", "okay", "ok"}
CONTEXT_PAUSE_S = 0.3
CONTEXT_ENDINGS = (",", "?", "...", "\u2026")
FILLER_PHRASES = [("you", "know"), ("i", "mean")]
# One habit, two spellings: count them under one key so "Okay, ... ok, ... okay," reaches 3.
FILLER_SPELLINGS = {"ok": "okay", "acha": "achha"}
# "right?" / "okay?" tagged onto a statement is filler ("...figured out, right?"); in a real
# question ("Is that right?", "Was I right?") it's the answer being checked, not filler.
QUESTION_STARTS = {
    "is", "was", "are", "am", "were", "isn't", "wasn't", "aren't", "that's", "do", "does",
    "did", "can", "could", "would", "will", "should",
}  # fmt: skip
SENTENCE_ENDS = (".", "?", "!")
CLAUSE_ENDS = (*SENTENCE_ENDS, ",")
LEADING_JOINERS = {"and", "so", "but"}  # "And is that right?" is still a real question

NON_WORD = "non_word"
FILLER_WORD = "filler_word"


class TranscribeError(Exception):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


@dataclass
class Word:
    text: str  # as Whisper wrote it, punctuation included ("so,")
    start: float
    end: float
    filler: bool = False  # counted: a non-word, or a filler word over FILLER_REPEAT_MIN
    filler_group: int | None = None  # "you know" = 2 words, 1 filler: both share a group
    kind: str | None = None  # NON_WORD or FILLER_WORD, when counted
    filler_key: str | None = None  # "so", "you know": what the filler-word count is kept under

    @property
    def norm(self) -> str:
        return normalize(self.text)


@dataclass
class Transcript:
    text: str
    words: list[Word]
    segments: list[dict] = field(default_factory=list)

    def filler_count(self) -> int:
        """Non-words plus filler words used as a habit."""
        return len({w.filler_group for w in self.words if w.filler})

    def non_word_count(self) -> int:
        return sum(1 for w in self.words if w.kind == NON_WORD)

    def filler_word_counts(self) -> dict[str, int]:
        """Each habitual filler word and how often it was used as filler, most first."""
        groups: dict[str, set[int]] = {}
        for w in self.words:
            if w.kind == FILLER_WORD:
                groups.setdefault(w.filler_key, set()).add(w.filler_group)
        return dict(sorted(((k, len(g)) for k, g in groups.items()), key=lambda kv: -kv[1]))

    def spoken_words(self) -> list[Word]:
        return [w for w in self.words if not w.filler]


def normalize(token: str) -> str:
    return re.sub(r"[^\w']", "", token.lower())


def _mark(words: list[Word], kind: str, key: str, group: int) -> None:
    for w in words:
        w.filler, w.filler_group, w.kind, w.filler_key = True, group, kind, key


def mark_fillers(words: list[Word]) -> None:
    group = 0
    i = 0
    while i < len(words):
        pair = (words[i].norm, words[i + 1].norm) if i + 1 < len(words) else None
        if pair in FILLER_PHRASES:
            _mark(words[i : i + 2], FILLER_WORD, " ".join(pair), group)
            group += 1
            i += 2
            continue
        if words[i].norm in NON_WORDS:
            _mark([words[i]], NON_WORD, words[i].norm, group)
            group += 1
        elif words[i].norm in FILLER_WORDS or _context_filler(words, i):
            key = FILLER_SPELLINGS.get(words[i].norm, words[i].norm)
            _mark([words[i]], FILLER_WORD, key, group)
            group += 1
        i += 1
    # Filler words count only as a habit: drop the ones used fewer than FILLER_REPEAT_MIN times.
    uses: dict[str, set[int]] = {}
    for w in words:
        if w.kind == FILLER_WORD:
            uses.setdefault(w.filler_key, set()).add(w.filler_group)
    for w in words:
        if w.kind == FILLER_WORD and len(uses[w.filler_key]) < FILLER_REPEAT_MIN:
            w.filler, w.filler_group, w.kind, w.filler_key = False, None, None, None


def _context_filler(words: list[Word], i: int) -> bool:
    w = words[i]
    if w.norm not in CONTEXT_FILLERS:
        return False
    if w.text.endswith("?") and w.norm in ("right", "okay", "ok") and _in_real_question(words, i):
        return False
    if w.text.endswith(CONTEXT_ENDINGS):
        return True
    if i + 1 == len(words):
        return False
    nxt = words[i + 1]
    # Not CONTEXT_FILLERS: "do it like so" is not filler ("Okay, so" is caught by its comma).
    return nxt.start - w.end >= CONTEXT_PAUSE_S or nxt.norm in (NON_WORDS | FILLER_WORDS)


def _in_real_question(words: list[Word], i: int) -> bool:
    """True when the clause ending at words[i] opens like a question (is, was, are...).

    The clause starts after the last . ? ! or comma, so "Okay, is that right?" is a question
    and "We figured it out, right?" is not. A leading and / so / but is skipped.
    """
    start = i
    while start > 0 and not words[start - 1].text.endswith(CLAUSE_ENDS):
        start -= 1
    while start < i and words[start].norm in LEADING_JOINERS:
        start += 1
    return start < i and words[start].norm in QUESTION_STARTS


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
