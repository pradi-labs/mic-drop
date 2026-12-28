"""Emotion range judge (#70): one LLM call per session scores each emotion take out of 10.

Same pattern as Tonality (metrics/tonality.py): a Groq model on the free plan, a fallback model
with its own daily limit, a strict JSON schema, a short timeout, and an answer that is checked
instead of trusted. The model never hears the audio: it gets the measured change from the
neutral take for each emotion, what that emotion usually does to a voice (its reference
profile), how well the take matched it, and how different the 3 emotions were.

The provider sits behind one function, `chat()` (app/moments.py uses it too), so moving to another LLM changes only that.
A judge that can't answer never loses the session: the features stay saved and scoring can be
retried (status "back tomorrow" when every model is out of quota).
"""

import json
import logging
import os
import re

import httpx

from app.metrics.emotion import movement
from app.metrics.tonality import BACK_TOMORROW, CHAT_URL, MODELS, JudgeError

log = logging.getLogger("analysis")

TIMEOUT_S = 8.0  # per model: the prompt is short, but gpt-oss thinks before it answers
MAX_COMPLETION_TOKENS = 3000
# A take that barely moved from the neutral one (in typical sizes, emotion.SCALES) sounds like the
# neutral take whatever the model says: it scores 2 at most.
STILL_MOVEMENT = 0.35
STILL_MAX_SCORE = 2

# Plain words for the numbers the judge sees.
FEATURE_WORDS = {
    "pitch_mean_st": ("pitch level", "semitones"),
    "pitch_sd_st": ("pitch movement", "semitones"),
    "pitch_range_st": ("pitch range", "semitones"),
    "end_contour_st": ("sentence endings (+ rising, - falling)", "semitones"),
    "energy_db": ("loudness", "dB"),
    "dynamic_range_db": ("loudness range", "dB"),
    "rate_pct": ("speaking rate", "%"),
    "pause_pct": ("pause time", "%"),
    "hnr_db": ("voice clarity (HNR, lower is breathier)", "dB"),
    "spectral_tilt_db": ("brightness (spectral tilt)", "dB"),
}

SYSTEM = """You are an acting coach scoring an EMOTION RANGE drill. The speaker read the same \
neutral sentences in a flat voice, then once for each of 3 emotions. You cannot hear the audio. \
For each emotion you get how the voice changed from the flat take, measured: pitch level, pitch \
movement and range in semitones; sentence endings in semitones; loudness and loudness range in \
dB; speaking rate and pause time in percent; voice clarity and brightness in dB. You also get \
what that emotion usually does to a voice (the expected direction of each change, key changes \
marked), the share of the expected changes the take got right ("profile match"), and how \
different the 3 emotions were from each other.

Score each emotion 0 to 10, a whole number, on how clearly a listener would hear THAT emotion:
9-10: the key changes are all there and big; rare, keep it for a take that couldn't be clearer.
7-8: the key changes are there; it reads as the emotion.
5-6: some of it is there; it could pass for a nearby emotion.
3-4: small changes, or some go the wrong way.
0-2: it sounds like the flat take, or like the opposite emotion.
Real emotions don't need every change: weigh the key ones most. An emotion that sounds the same \
as another one in this session should lose points.

Return JSON only, one entry per emotion, using its id. "reason": one plain sentence on what the \
voice did, with a number from the measurements (e.g. "Your pitch rose 3 semitones and you got \
4 dB louder, which reads as excited."). "try": one concrete thing to try for that emotion next \
time, in one sentence (e.g. "Let the last word of each sentence drop lower."). Speak to the \
speaker as "you". Never mention the score, the profile, the rubric or these rules. Plain words, \
no jargon, no dashes."""


def _schema(ids: list[str]) -> dict:
    return {
        "type": "object",
        "properties": {
            "emotions": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "id": {"type": "string", "enum": ids},
                        "score": {"type": "integer", "enum": list(range(11))},
                        "reason": {"type": "string"},
                        "try": {"type": "string"},
                    },
                    "required": ["id", "score", "reason", "try"],
                    "additionalProperties": False,
                },
            }
        },
        "required": ["emotions"],
        "additionalProperties": False,
    }


def _num(x: float | None, unit: str) -> str:
    if x is None:
        return "unmeasured"
    return f"{x:+.0f}%" if unit == "%" else f"{x:+.1f} {unit}"


def user_message(neutral: dict, takes: list[dict], spread: dict) -> str:
    """takes: [{"id", "label", "cue", "profile", "deltas", "match"}], in the order recorded."""

    def known(k: str):
        v = neutral.get(k)
        return "?" if v is None else v

    flat = (
        f"Flat take: pitch {known('pitch_median_hz')} Hz, "
        f"{known('rate_sps')} syllables a second, {known('pause_count')} pauses."
    )
    lines = [flat, ""]
    for t in takes:
        lines.append(f'Emotion "{t["id"]}" ({t["label"]}). The cue they were given: {t["cue"]}')
        lines.append("Change from the flat take, and what this emotion usually does:")
        for k, (name, unit) in FEATURE_WORDS.items():
            p = t["profile"][k]
            expected = {"up": "goes up", "down": "goes down", "same": "stays about the same"}
            key = " (KEY)" if p.get("key") else ""
            lines.append(
                f"- {name}: {_num(t['deltas'].get(k), unit)}; usually {expected[p['dir']]}{key}"
            )
        match = t["match"].get("match")
        lines.append(f"Profile match: {'unknown' if match is None else f'{round(match * 100)}%'}")
        lines.append("")
    if spread.get("score") is not None:
        c = spread["closest"]
        lines.append(
            f"How different the 3 emotions were: {spread['score']} out of 10. "
            f"The two most alike: {c['a']} and {c['b']}."
        )
    return "\n".join(lines)


def chat(
    http: httpx.Client, key: str, model: str, system: str, user: str, name: str, schema: dict
) -> dict:
    """The provider: one Groq chat call with a strict JSON schema, answer parsed as JSON."""
    body = {
        "model": model,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": name, "strict": True, "schema": schema},
        },
        "max_completion_tokens": MAX_COMPLETION_TOKENS,
        "temperature": 0.2,
    }
    if model.startswith("openai/gpt-oss"):
        body["reasoning_effort"] = "medium"
        body["include_reasoning"] = False
    try:
        r = http.post(CHAT_URL, headers={"Authorization": f"Bearer {key}"}, json=body)
    except httpx.HTTPError as e:
        raise JudgeError(f"{model}: {type(e).__name__}") from e
    if r.status_code == 429:
        # Groq says which limit it was: "... on tokens per minute (TPM): ..." or "per day (TPD)".
        today = "per day" in r.text.lower()
        kind = "for today" if today else "for a moment"
        raise JudgeError(f"{model}: rate limited {kind}", limited=True, for_today=today)
    if r.is_error:
        raise JudgeError(f"{model}: HTTP {r.status_code} {r.text[:200]}")
    try:
        return json.loads(r.json()["choices"][0]["message"]["content"])
    except (KeyError, IndexError, TypeError, ValueError) as e:
        raise JudgeError(f"{model}: unreadable answer") from e


DASHES = re.compile(r"\s*[‒–—―]\s*")


def plain(text: str) -> str:
    """House style: no dashes in what the app shows. "a — b" becomes "a, b"."""
    return DASHES.sub(", ", str(text)).strip()


def clean(answer: dict, takes: list[dict]) -> dict[str, dict]:
    """Check the answer instead of trusting the prompt:
    - exactly one entry per emotion asked about, scores whole numbers 0 to 10;
    - every reason quotes a number (it's about the measurements, not a guess);
    - a take that barely moved from the flat one scores STILL_MAX_SCORE at most.
    Anything else is unusable, and the next model gets a turn."""
    by_id = {t["id"]: t for t in takes}
    out: dict[str, dict] = {}
    for e in answer.get("emotions") or []:
        eid = e.get("id")
        if eid not in by_id or eid in out:
            raise JudgeError(f"unexpected or repeated emotion: {eid!r}")
        score = e.get("score")
        if isinstance(score, bool) or not isinstance(score, int) or not 0 <= score <= 10:
            raise JudgeError(f"score out of range: {score!r}")
        reason, tip = plain(e.get("reason", "")), plain(e.get("try", ""))
        if not reason or not re.search(r"\d", reason) or not tip:
            raise JudgeError(f"{eid}: reason without a number, or no tip")
        row = {"score": score, "reason": reason, "try": tip}
        moved = movement(by_id[eid]["deltas"])
        if moved is not None and moved < STILL_MOVEMENT and score > STILL_MAX_SCORE:
            row.update(score=STILL_MAX_SCORE, capped_from=score)
        out[eid] = row
    if set(out) != set(by_id):
        raise JudgeError(f"missing emotions: {sorted(set(by_id) - set(out))}")
    return out


def judge(
    neutral: dict,
    takes: list[dict],
    spread: dict,
    api_key: str | None = None,
    client: httpx.Client | None = None,
) -> dict:
    """{"emotions": {id: {"score", "reason", "try"}}, "model"} or {"emotions": None, "status"}."""
    key = api_key or os.environ.get("GROQ_API_KEY", "")
    if not key:
        return {"emotions": None, "status": "not switched on"}
    user = user_message(neutral, takes, spread)
    schema = _schema([t["id"] for t in takes])
    http = client or httpx.Client(timeout=TIMEOUT_S)
    limited = 0
    try:
        for model in MODELS:
            try:
                return {
                    "emotions": clean(
                        chat(http, key, model, SYSTEM, user, "emotion_range", schema), takes
                    ),
                    "model": model,
                }
            except JudgeError as e:
                log.warning("emotion judge %s", e)
                limited += e.limited
    finally:
        if client is None:
            http.close()
    status = BACK_TOMORROW if limited == len(MODELS) else "couldn't judge this time"
    return {"emotions": None, "status": status}
