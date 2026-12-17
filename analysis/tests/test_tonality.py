"""Tonality (#23): sentences, per-sentence numbers, the judge call and its fallbacks. No live Groq:
the judge answers from tests/fixtures/groq_tonality.json, a real response shape."""

import json
from pathlib import Path

import httpx
import numpy as np
import pytest

from app.metrics.melody import PitchTrack
from app.metrics.tonality import (
    BACK_TOMORROW,
    MODELS,
    _find,
    _trim,
    _widen,
    features,
    sentences,
    tonality,
)
from app.metrics.volume import Loudness
from app.transcribe import parse_response

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "groq_tonality.json").read_text())
KEY = "test-key"

# Three statements and a question, 1 s apart. Times in seconds.
LINES = [
    ("I run a small design studio.", 0.0),
    ("We rebuilt a checkout last year.", 2.5),
    ("It doubled sign-ups.", 5.0),
    ("Is that the kind of thing you need?", 7.0),
]


def transcript():
    words = []
    for text, t0 in LINES:
        for i, w in enumerate(text.split()):
            words.append({"word": w, "start": t0 + i * 0.3, "end": t0 + i * 0.3 + 0.25})
    return parse_response({"text": " ".join(t for t, _ in LINES), "words": words})


def track(rise_on: set[int]):
    """Flat pitch, except the last 0.5 s of the listed sentences climbs 3 semitones."""
    t = transcript()
    times = np.arange(0, 10, 0.01)
    st = np.zeros_like(times)
    for i, s in enumerate(sentences(t)):
        if i in rise_on:
            m = (times >= s.end - 0.5) & (times <= s.end)
            st[m] = np.linspace(0, 3, m.sum())
    return PitchTrack(times, st, 150.0)


def loud():
    db = np.full(1000, -30.0)
    db[500:700] = -24.0  # sentence 3 ("It doubled sign-ups.") is louder
    return Loudness(db, threshold=-50.0)


def groq(*answers):
    """A fake Groq that gives each answer in turn: a dict (the fixture), or a status code."""
    seen: list[dict] = []
    queue = list(answers)

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(json.loads(request.content))
        a = queue.pop(0)
        if isinstance(a, int):
            return httpx.Response(a, json={"error": {"message": "nope"}},
                                  headers={"retry-after": "7"} if a == 429 else {})  # fmt: skip
        return httpx.Response(200, json=a)

    return httpx.Client(transport=httpx.MockTransport(handle)), seen


def answer(content: dict | str) -> dict:
    out = json.loads(json.dumps(FIXTURE))
    out["choices"][0]["message"]["content"] = (
        content if isinstance(content, str) else json.dumps(content)
    )
    return out


def good(score: int) -> dict:
    """An answer that passes the checks: a real quote and a why."""
    return answer({"score": score, "try": "Land it down.",
                   "reasons": [{"quote": "It doubled sign-ups", "why": "Louder by 4.5 dB."}]})  # fmt: skip


def lively():
    """A track with real movement (spread well over 2 st), so the flat cap doesn't apply."""
    tr = track(set())
    tr.semitones = 4 * np.sin(tr.times * 3)
    return tr


def test_sentences_split_on_end_punctuation():
    s = sentences(transcript())
    assert [x.text for x in s] == [t for t, _ in LINES]
    assert [x.question for x in s] == [False, False, False, True]


def test_features_measure_endings_loudness_and_upspeak():
    f = features(transcript(), track(rise_on={0, 3}), loud())
    rows = f["sentences"]
    assert [r["end"] for r in rows] == ["rising", "flat", "flat", "rising"]
    assert rows[2]["loud_db"] > 0 > rows[0]["loud_db"]  # louder than their own average
    assert rows[0]["wpm"] == pytest.approx(6 / 1.75 * 60, abs=1)
    # The question's rise doesn't count: 1 of 3 statements ends on a rise
    assert f["statements_measured"] == 3 and f["upspeak_ratio"] == 0.33
    # Range inside a sentence: the rising one moves, the flat ones don't
    assert rows[0]["range_st"] > 1.5 and rows[1]["range_st"] == 0.0
    assert f["pitch_spread"] is not None


def test_judge_answers_from_the_first_model_with_quotes_checked():
    recorded = json.loads(FIXTURE["choices"][0]["message"]["content"])
    http, seen = groq(answer({**recorded, "score": 6}))  # recorded on the old scale, so lift it
    r = tonality(transcript(), track({0}), loud(), prompt="Tell us about your work",
                 five_words=["warm", "sure"], api_key=KEY, client=http)  # fmt: skip
    # The model says 6, but this voice is flat (spread 0.4): capped at 4 in code
    assert r["score"] == 4 and r["capped_from"] == 6 and r["model"] == MODELS[0]
    assert len(r["reasons"]) == 2 and all(x["quote"] and x["why"] for x in r["reasons"])
    assert r["try"]
    body = seen[0]
    assert body["model"] == "openai/gpt-oss-120b"
    assert body["response_format"]["json_schema"]["strict"] is True
    assert body["reasoning_effort"] == "medium"
    user = body["messages"][1]["content"]
    assert "Tell us about your work" in user and "warm, sure" in user
    assert '"It doubled sign-ups." [range: 0.0 st; end: flat' in user
    assert '"Is that the kind of thing you need?" [QUESTION; range:' in user
    assert "Pitch spread: 0.4 semitones (flat;" in user


def test_a_reason_that_quotes_nothing_said_is_dropped():
    made_up = {"score": 4, "try": "Land it down.", "reasons": [
        {"quote": "We rebuilt a checkout", "why": "Flat at -0.1 st."},
        {"quote": "I am the best designer alive", "why": "Invented."},
    ]}  # fmt: skip
    http, _ = groq(answer(made_up))
    r = tonality(transcript(), track(set()), loud(), api_key=KEY, client=http)
    assert [x["quote"] for x in r["reasons"]] == ["We rebuilt a checkout"]


def test_reasons_that_quote_nothing_on_both_models_never_show_a_bare_number():
    made_up = answer({"score": 3, "try": "x", "reasons": [{"quote": "Never said", "why": "y"}]})
    http, _ = groq(made_up, made_up)
    r = tonality(transcript(), lively(), loud(), api_key=KEY, client=http)
    assert r["score"] is None and r["status"] == "couldn't judge this time"


def test_a_flat_voice_is_capped_at_4_in_code():
    http, _ = groq(good(9))
    r = tonality(transcript(), track(set()), loud(), api_key=KEY, client=http)  # spread 0.0
    assert r["score"] == 4 and r["capped_from"] == 9
    http, _ = groq(good(9))
    r = tonality(transcript(), lively(), loud(), api_key=KEY, client=http)
    assert r["score"] == 9 and "capped_from" not in r


def test_scores_out_of_10_only():
    for bad in (0, 11):
        http, _ = groq(good(bad), good(bad))
        r = tonality(transcript(), lively(), loud(), api_key=KEY, client=http)
        assert r["score"] is None
    http, _ = groq(good(10))
    assert tonality(transcript(), lively(), loud(), api_key=KEY, client=http)["score"] == 10


def test_falls_back_when_the_first_model_is_out_of_quota():
    http, seen = groq(429, good(2))
    r = tonality(transcript(), track(set()), loud(), api_key=KEY, client=http)
    assert r["score"] == 2 and r["model"] == "qwen/qwen3.8-27b"
    assert "reasoning_effort" not in seen[1]  # gpt-oss only


@pytest.mark.parametrize(
    ("answers", "status"),
    [((429, 429), BACK_TOMORROW), ((500, 429), "couldn't judge this time")],
)
def test_both_models_out_never_fails_the_take(answers, status):
    http, _ = groq(*answers)
    r = tonality(transcript(), track(set()), loud(), api_key=KEY, client=http)
    assert r["score"] is None and r["status"] == status


BAD = [
    "not json",
    json.dumps({"score": 9, "reasons": [], "try": ""}),
    # Prashasti's #36 review: a 0 on a normal take, and a score whose quotes were never said
    json.dumps({"score": 0, "try": "x", "reasons": [{"quote": "It doubled sign-ups", "why": "y"}]}),
    json.dumps(
        {
            "score": 2,
            "try": "x",
            "reasons": [
                {"quote": "I never said this", "why": "y"},
                {"quote": "Nor this", "why": "z"},
            ],
        }
    ),
    json.dumps({"score": True, "try": "x", "reasons": [{"quote": "It doubled", "why": "y"}]}),
]


@pytest.mark.parametrize("bad", BAD)
def test_an_unusable_answer_moves_to_the_next_model(bad):
    http, _ = groq(answer(bad), good(1))
    r = tonality(transcript(), track(set()), loud(), api_key=KEY, client=http)
    assert r["score"] == 1 and r["model"] == MODELS[1]


def test_too_few_sentences_is_not_sent():
    one = parse_response({"text": "Hi.", "words": [{"word": "Hi.", "start": 0, "end": 0.3}]})
    http, seen = groq()
    r = tonality(one, None, None, api_key=KEY, client=http)
    assert r["score"] is None and seen == []


def test_you_said_shows_the_transcript_words_not_the_model_copy():
    # Prashasti's #36 note: the model can lower-case or re-punctuate the quote.
    http, _ = groq(answer({"score": 3, "try": "x",
                           "reasons": [{"quote": "it doubled SIGN UPS", "why": "Louder by 4.5 dB."}]}))  # fmt: skip
    r = tonality(transcript(), lively(), loud(), api_key=KEY, client=http)
    assert r["reasons"][0]["quote"] == "It doubled sign-ups"


def test_a_quote_must_match_whole_words():
    assert _find("doubled sign", "It doubled sign-ups.") == "doubled sign"
    assert _find("double", "It doubled sign-ups.") is None
    assert _find("", "It doubled.") is None


def test_a_long_quote_keeps_its_last_12_words():
    # A run-on quote filled the scorecard row (a ~50-word sentence on a real take).
    long = "Hey, hi, so, right now, I have given an HR round on founders of his role, okay, which is in IND Money"
    cut = _trim(long)
    assert cut.startswith("…") and len(cut[1:].split()) == 12 and cut.endswith("IND Money")
    assert _trim("And I mean it") == "And I mean it"


def test_a_short_quote_grows_back_to_6_words_of_its_sentence():
    # Live run: the judge quoted "right" and "that statement".
    s = "And honestly it is the best thing to do that statement"
    assert _widen("that statement", s) == "…best thing to do that statement"
    assert _widen("Very good", "Very good.") == "Very good"
    assert _widen("it", "I mean it.") == "I mean it"
