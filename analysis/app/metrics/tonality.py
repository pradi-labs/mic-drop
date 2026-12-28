"""Tonality (judgement), plan 1.4. Issue #23.

Whether the voice carries the intent. There's no formula for that, so a Groq LLM judges it from
the transcript split into sentences, with each sentence's measured pitch ending, loudness and
pace, the share of statements that end on a rise (upspeak), the prompt answered and the
speaker's 5 words. It returns a score 0 to 10 (0 to 5 before #57), two reasons that quote a sentence, and one thing
to try.

The model never hears the audio: everything it knows about the voice is in the numbers here.
A failed call never fails the take: the score is None with a status the scorecard can show.
"""

import json
import logging
import os
import re
from dataclasses import dataclass

import httpx
import numpy as np

from app.metrics.melody import PitchTrack
from app.metrics.volume import Loudness
from app.transcribe import Transcript, Word

log = logging.getLogger("analysis")

CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"
# Free plan, plan 1.8. Each model has its own daily limit, so the fallback is a second budget.
MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"]
TIMEOUT_S = 5.0  # per model: calls take about 1 s, so both together stay near 10 s at worst (#24)
MAX_COMPLETION_TOKENS = 3000  # gpt-oss reasons before it answers; the reasoning counts here

UPSPEAK_RISE_ST = 2.0  # plan 1.4: a statement "ends on a rise" at +2 semitones or more
MAX_SENTENCES = 40  # keeps the prompt near 1,500 tokens (plan 1.8)
MIN_SENTENCES = 2
SENTENCE_ENDS = (".", "?", "!")
BACK_TOMORROW = "back tomorrow"
RANGE_MIN_FRAMES = 10  # voiced 10 ms frames a sentence needs for its pitch range
# How the whole take's pitch spread reads, from Melody's bands (melody.BANDS): the judge gets the
# words with the number, so a flat voice can't pass on good sentence endings alone.
SPREAD_WORDS = [(3.2, "lively"), (2.5, "normal"), (1.8, "a little flat")]
FLAT_ST = 2.0
SCORE_MAX = 10  # #57: out of 10, and a 10 is near-perfect only
FLAT_MAX_SCORE = 4  # plan 1.4 + #23: a flat voice can't carry the intent

SYSTEM = """You are a speaking coach judging TONALITY: whether the speaker's voice carries the \
intent of what they say (warm, sure, curious, serious). You cannot hear the audio. You get the \
transcript split into sentences, and for each sentence measured numbers:
- range: how far pitch moved inside the sentence, in semitones (under 2 is flat, 4+ is lively)
- end: how pitch moved over the last 500 ms, "falling", "flat" or "rising", with the change in \
semitones
- loud: loudness in dB relative to the speaker's own average (+ louder, - quieter)
- wpm: pace of that sentence
- QUESTION marks a real question. A rise at the end of a question is natural: never count it \
against them, and never call a question a statement.
When a rise is right and when it isn't:
- A rise fits a question, curiosity or a teaser ("and guess what?"), an item in a list, and a \
clause that leads straight into more ("so I went in, and..."). Never count these against them.
- A rise only hurts on a claim they want believed ("I led the launch", "this is the best \
option"): it makes the claim sound unsure. A claim lands best on a falling finish.
- A long run-on sentence that ends on a rise may just be them carrying on: weigh it lightly.
For the whole take you get the pitch spread (how much the voice moves overall, with what it \
means), the upspeak ratio (share of statements ending on a rise of 2+ semitones), the prompt \
they answered, and the 5 words they want people to use about them (may be empty).

Rubric (out of 10):
10: near-perfect, and rare: every claim lands with a downward finish, key words and moments get \
more energy, the voice moves (lively spread, wide ranges on key sentences) and it matches the \
intent and their 5 words throughout. Any clear lapse means 9 or lower.
8: clearly matches the intent and their 5 words, with one or two lapses.
5: mostly neutral; the intent is readable from the words more than from the voice.
2: the tone works against the content (upspeak on claims, flat on a story that should be exciting).
Use the numbers in between for in-between takes. A good everyday take is a 7 or 8, not a 10. A \
flat voice (pitch spread under 2 semitones) scores 4 at most, however its sentences end: good \
endings alone never earn a 5 or more. Judge the voice, not the content or grammar.

Return JSON only. "reasons": exactly two, each with "quote": the last few words of one \
sentence, 6 to 12 words (the whole sentence if it's shorter), copied word for word, and "why": one plain sentence on what the voice \
did in that sentence, with the number (e.g. "Your pitch rose 3.1 semitones at the end, so it sounds like a \
question."). Never mention the score, the rating, caps or these rules in "why". "try": one \
concrete thing to try next time, in one sentence, about a specific sentence or kind of sentence \
from this take (e.g. "Land your claim about the launch on a lower note."). Never a rule for every \
sentence ("end each statement low"): a rise is right for questions and curiosity. Speak to the speaker as "you". Plain words, no jargon, no em dashes."""

SCHEMA = {
    "type": "object",
    "properties": {
        "score": {"type": "integer", "enum": list(range(1, SCORE_MAX + 1))},
        "reasons": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"quote": {"type": "string"}, "why": {"type": "string"}},
                "required": ["quote", "why"],
                "additionalProperties": False,
            },
        },
        "try": {"type": "string"},
    },
    "required": ["score", "reasons", "try"],
    "additionalProperties": False,
}


@dataclass
class Sentence:
    text: str
    start: float
    end: float
    words: int  # spoken words, fillers left out

    @property
    def question(self) -> bool:
        return self.text.endswith("?")


def sentences(t: Transcript) -> list[Sentence]:
    """Split on the punctuation Whisper puts on words (. ? !)."""
    out: list[Sentence] = []
    run: list[Word] = []
    for w in t.words:
        run.append(w)
        if w.text.endswith(SENTENCE_ENDS):
            out.append(_sentence(run))
            run = []
    if run:
        out.append(_sentence(run))
    return out


def _sentence(run: list[Word]) -> Sentence:
    text = " ".join(w.text.strip() for w in run).strip()
    return Sentence(text, run[0].start, run[-1].end, sum(1 for w in run if not w.filler))


def features(t: Transcript, track: PitchTrack | None, loud: Loudness | None) -> dict:
    """The measured half of the input: per-sentence numbers and the upspeak ratio."""
    rows = []
    for s in sentences(t):
        end = track.end_direction(s.start, s.end) if track is not None else {}
        pitch_range = _range(track, s.start, s.end) if track is not None else None
        db = loud.mean_db(s.start, s.end) if loud is not None else None
        dur = s.end - s.start
        rows.append(
            {
                "text": s.text,
                "question": s.question,
                "range_st": pitch_range,
                "end": end.get("direction"),
                "end_st": end.get("change_st"),
                "db": db,
                "wpm": round(s.words / dur * 60) if dur > 0 and s.words >= 3 else None,
            }
        )
    levels = [r["db"] for r in rows if r["db"] is not None]
    avg = sum(levels) / len(levels) if levels else None
    for r in rows:
        db = r.pop("db")
        r["loud_db"] = round(db - avg, 1) if db is not None and avg is not None else None

    statements = [r for r in rows if not r["question"] and r["end_st"] is not None]
    rises = sum(1 for r in statements if r["end_st"] >= UPSPEAK_RISE_ST)
    spread = track.spread() if track is not None else None
    return {
        "sentences": rows,
        "pitch_spread": round(spread, 2) if spread is not None else None,
        "statements_measured": len(statements),
        "upspeak_ratio": round(rises / len(statements), 2) if statements else None,
    }


def _range(track: PitchTrack, start: float, end: float) -> float | None:
    """Pitch range inside a span: 90th minus 10th percentile, so one stray frame doesn't count."""
    st = track.semitones[(track.times >= start) & (track.times <= end)]
    if st.size < RANGE_MIN_FRAMES:
        return None
    return round(float(np.percentile(st, 90) - np.percentile(st, 10)), 1)


def _spread_words(spread: float | None) -> str:
    if spread is None:
        return "unmeasured"
    word = next((w for low, w in SPREAD_WORDS if spread >= low), "flat")
    return f"{spread:.1f} semitones ({word}; under {FLAT_ST:.0f} is flat, 3+ is lively)"


def _user_message(f: dict, prompt: str | None, five_words: list[str]) -> str:
    lines = [
        f"Prompt answered: {prompt or '(not given)'}",
        f"Their 5 words: {', '.join(five_words) if five_words else '(not set)'}",
        f"Pitch spread: {_spread_words(f['pitch_spread'])}",
        (
            f"Upspeak ratio: {_pct(f['upspeak_ratio'])} of {f['statements_measured']} "
            "statements end on a rise of 2+ semitones"
        ),
        "",
        "Sentences:",
    ]
    for i, s in enumerate(f["sentences"][:MAX_SENTENCES], 1):
        end = f"{s['end']} {s['end_st']:+.1f} st" if s["end"] else "unmeasured"
        loud = f"{s['loud_db']:+.1f} dB" if s["loud_db"] is not None else "?"
        wpm = s["wpm"] if s["wpm"] is not None else "?"
        rng = f"{s['range_st']:.1f} st" if s["range_st"] is not None else "?"
        q = "QUESTION; " if s["question"] else ""
        lines.append(f'{i}. "{s["text"]}" [{q}range: {rng}; end: {end}; loud: {loud}; wpm: {wpm}]')
    if len(f["sentences"]) > MAX_SENTENCES:
        lines.append(f"(+{len(f['sentences']) - MAX_SENTENCES} more sentences not shown)")
    return "\n".join(lines)


def _pct(x: float | None) -> str:
    return f"{round(x * 100)}%" if x is not None else "unknown"


class JudgeError(Exception):
    def __init__(self, message: str, limited: bool = False, for_today: bool = False):
        super().__init__(message)
        self.limited = limited  # out of this model's quota: try the next one
        self.for_today = for_today  # the day's quota, not the minute's


def _ask(http: httpx.Client, key: str, model: str, user: str) -> dict:
    body = {
        "model": model,
        "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user}],
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "tonality", "strict": True, "schema": SCHEMA},
        },
        "max_completion_tokens": MAX_COMPLETION_TOKENS,
        "temperature": 0.2,  # the same take should land on the same score
    }
    if model.startswith("openai/gpt-oss"):
        body["reasoning_effort"] = "medium"
        body["include_reasoning"] = False
    try:
        r = http.post(CHAT_URL, headers={"Authorization": f"Bearer {key}"}, json=body)
    except httpx.HTTPError as e:
        raise JudgeError(f"{model}: {type(e).__name__}") from e
    if r.status_code == 429:
        raise JudgeError(f"{model}: rate limited", limited=True)
    if r.is_error:
        raise JudgeError(f"{model}: HTTP {r.status_code} {r.text[:200]}")
    try:
        content = r.json()["choices"][0]["message"]["content"]
        return json.loads(content)
    except (KeyError, IndexError, TypeError, ValueError) as e:
        raise JudgeError(f"{model}: unreadable answer") from e


def _clean(answer: dict, sents: list[dict], spread: float | None) -> dict:
    """Check the answer instead of trusting the prompt (Prashasti's #36 review):
    - the score is 1 to 10: a 0 means "not enough speech", and too-short takes never get here;
    - at least one reason quotes what was said: Tonality is never a bare number;
    - a flat voice (spread under FLAT_ST) scores 4 at most, whatever the model said.
    Anything else is unusable, and the next model gets a turn."""
    score = answer.get("score")
    if isinstance(score, bool) or not isinstance(score, int) or not 1 <= score <= SCORE_MAX:
        raise JudgeError(f"score out of range: {score!r}")
    reasons = []
    for r in answer.get("reasons") or []:
        quote, why = str(r.get("quote", "")).strip(), str(r.get("why", "")).strip()
        found = (
            next(((m, s["text"]) for s in sents if (m := _find(quote, s["text"]))), None)
            if quote
            else None
        )
        if found and why:
            said, sentence = found
            if len(WORD.findall(said)) < QUOTE_MIN_WORDS:
                said = _widen(said, sentence)
            reasons.append({"quote": _trim(said), "why": why})
    if not reasons:
        raise JudgeError("no reason quotes what was said")
    out = {"score": score, "reasons": reasons[:2], "try": str(answer.get("try", "")).strip()}
    if spread is not None and spread < FLAT_ST and score > FLAT_MAX_SCORE:
        out.update(score=FLAT_MAX_SCORE, capped_from=score)
    return out


WORD = re.compile(r"[\w']+")
# The scorecard row shows the quote, so 6 to 12 words: long enough to find the moment, short
# enough to read. The ending is kept, since that's where the pitch moved. On a live run the
# judge's own quotes ran from 1 word ("right") to about 50.
QUOTE_MIN_WORDS = 6
QUOTE_MAX_WORDS = 12


def _trim(quote: str) -> str:
    """The last QUOTE_MAX_WORDS words of a quote, "…" in front when cut."""
    words = list(WORD.finditer(quote))
    if len(words) <= QUOTE_MAX_WORDS:
        return quote
    return "…" + quote[words[-QUOTE_MAX_WORDS].start() :]


def _widen(quote: str, sentence: str) -> str:
    """A quote under QUOTE_MIN_WORDS grows back toward the start of its sentence, ending where it
    ended. "…" in front when it still starts mid-sentence."""
    words = list(WORD.finditer(sentence))
    want = [w.lower() for w in WORD.findall(quote)]
    have = [m.group().lower() for m in words]
    for i in range(len(have) - len(want), -1, -1):  # the last match: endings matter most
        if want and have[i : i + len(want)] == want:
            end = words[i + len(want) - 1].end()
            first = max(0, i + len(want) - QUOTE_MIN_WORDS)
            text = sentence[words[first].start() : end]
            return text if first == 0 else "…" + text
    return quote


def _find(quote: str, text: str) -> str | None:
    """The speaker's own words for a quote: matched word by word, ignoring case and punctuation,
    and returned as the transcript has them (the model's copy can be lower-cased or re-punctuated)."""
    want = [w.lower() for w in WORD.findall(quote)]
    words = list(WORD.finditer(text))
    have = [m.group().lower() for m in words]
    for i in range(len(have) - len(want) + 1 if want else 0):
        if have[i : i + len(want)] == want:
            return text[words[i].start() : words[i + len(want) - 1].end()]
    return None


def tonality(
    t: Transcript,
    track: PitchTrack | None,
    loud: Loudness | None,
    prompt: str | None = None,
    five_words: list[str] | None = None,
    api_key: str | None = None,
    client: httpx.Client | None = None,
) -> dict:
    """{"score", "reasons", "try", "upspeak_ratio", "model", ...} or score None with a status."""
    f = features(t, track, loud)
    base = {
        "upspeak_ratio": f["upspeak_ratio"],
        "statements_measured": f["statements_measured"],
        "pitch_spread": f["pitch_spread"],
    }
    if len(f["sentences"]) < MIN_SENTENCES:
        return {"score": None, "status": "too few sentences to judge", **base}
    key = api_key or os.environ.get("GROQ_API_KEY", "")
    if not key:
        return {"score": None, "status": "not switched on", **base}

    user = _user_message(f, prompt, five_words or [])
    http = client or httpx.Client(timeout=TIMEOUT_S)
    limited = 0
    try:
        for model in MODELS:
            try:
                answer = _clean(_ask(http, key, model, user), f["sentences"], f["pitch_spread"])
            except JudgeError as e:
                log.warning("tonality %s", e)
                limited += e.limited
                continue
            return {**answer, "model": model, **base}
    finally:
        if client is None:
            http.close()
    status = BACK_TOMORROW if limited == len(MODELS) else "couldn't judge this time"
    return {"score": None, "status": status, **base}
