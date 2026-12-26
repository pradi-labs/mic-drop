import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app, get_script_marker
from app.metrics.tonality import BACK_TOMORROW, MODELS, JudgeError
from app.script_marks import MAX_PHRASES, clean, mark, user_message

PHRASES = [
    "My laptop was gone.",
    "Four months of hard work.",
    "So I ran back to the station!",
    "The platform was almost empty.",
    "And guess who was waiting?",
]


def m(phrase, pitch="none", volume="none", pace="none", pause=False, weight=2, why="It lands."):
    return {
        "phrase": phrase, "pitch": pitch, "volume": volume, "pace": pace,
        "pause": pause, "weight": weight, "why": why,
    }  # fmt: skip


def groq(*answers):
    seen = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(json.loads(request.content))
        a = answers[len(seen) - 1]
        if isinstance(a, int):
            return httpx.Response(a, json={"error": "nope"})
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(a)}}]})

    return httpx.Client(transport=httpx.MockTransport(handle)), seen


def test_marks_come_back_by_phrase_from_0_in_order():
    got = clean({"marks": [m(3, volume="up", pace="up"), m(1, pitch="down", pause=True)]}, PHRASES)
    assert got == [
        {"phrase": 0, "cues": ["pitch_down"], "pause": True, "why": "It lands."},
        {"phrase": 2, "cues": ["faster", "louder"], "pause": False, "why": "It lands."},
    ]


def test_no_pace_on_a_phrase_under_5_words():
    assert clean({"marks": [m(1, pace="down", volume="down")]}, PHRASES)[0]["cues"] == ["quieter"]
    assert clean({"marks": [m(2, pace="down")]}, PHRASES)[0]["cues"] == ["slower"]  # 5 words
    with pytest.raises(JudgeError):
        clean({"marks": [m(1, pace="down")]}, PHRASES)  # nothing left


def test_never_more_than_2_cues():
    assert clean({"marks": [m(3, "up", "up", "up")]}, PHRASES)[0]["cues"] == ["faster", "louder"]


def test_what_doesnt_fit_the_script_is_dropped():
    bad = [m(0, "up"), m(6, "up"), m(True, "up"), m("2", "up"), m(4), {}, "x", m(5, pause=True)]
    assert clean({"marks": [*bad, m(2, "up"), m(2, "down")]}, PHRASES) == [
        {"phrase": 1, "cues": ["pitch_up"], "pause": False, "why": "It lands."}
    ]
    for answer in ({}, {"marks": None}, {"marks": []}, [], {"marks": bad}):
        with pytest.raises(JudgeError):
            clean(answer, PHRASES)


def test_too_many_marks_keep_the_heaviest():
    phrases = ["one two three four five six"] * 20
    marks = [m(i, "up", weight=3 if i > 15 else 1) for i in range(1, 21)]
    got = [x["phrase"] for x in clean({"marks": marks}, phrases)]
    assert len(got) == 8 and got[-5:] == [15, 16, 17, 18, 19]
    assert len(clean({"marks": [m(i, "up") for i in range(1, 6)]}, PHRASES)) == 3


def test_the_reason_is_short_and_has_no_dashes():
    got = clean({"marks": [m(1, "up", why="Your point — " + "let it land " * 30)]}, PHRASES)
    assert "—" not in got[0]["why"] and len(got[0]["why"]) <= 140


def test_a_phrase_cant_break_out_of_its_line():
    assert user_message(["a\n2. b", "c"]) == "The script:\n1. a 2. b\n2. c"


def test_the_second_model_gets_a_turn_and_both_out_says_tomorrow():
    http, seen = groq(429, {"marks": [m(1, "down")]})
    got = mark(PHRASES, api_key="k", client=http)
    assert got["model"] == MODELS[1] and len(got["marks"]) == 1
    assert [s["model"] for s in seen] == MODELS
    assert mark(PHRASES, api_key="k", client=groq(429, 429)[0]) == {
        "marks": None, "status": BACK_TOMORROW,
    }  # fmt: skip
    assert mark(PHRASES, api_key="k", client=groq(429, 500)[0])["status"].startswith("couldn't")


def test_the_script_never_reaches_the_log(caplog):
    mark(["My secret plan is this one."], api_key="k", client=groq(400, {"marks": []})[0])
    assert caplog.records and "secret" not in caplog.text


def test_the_route_needs_the_token_and_checks_the_phrases(monkeypatch):
    monkeypatch.setenv("ANALYSIS_TOKEN", "t")
    app.dependency_overrides[get_script_marker] = lambda: lambda p: {"marks": [], "n": len(p)}
    try:
        c, auth = TestClient(app), {"Authorization": "Bearer t"}

        def post(phrases, **kw):
            return c.post("/script/mark", json={"phrases": phrases}, **kw)

        assert post(PHRASES).status_code == 401
        assert post(PHRASES, headers=auth).json()["n"] == 5
        for bad in ([], [" "], ["a"] * (MAX_PHRASES + 1), ["a" * 9001]):
            assert post(bad, headers=auth).status_code == 422
    finally:
        app.dependency_overrides.pop(get_script_marker)
