"""R5 Rush and Land, your own story (#143): phrases, the AI's pick, and what passes."""

import json

import httpx
import pytest

from app import moments
from app.metrics.tonality import MODELS, JudgeError
from app.moments import PickError, check_story, clean, is_own, phrases, pick

PARAMS = {"min_slower_pct": 20, "min_slow": 2}
WHY = {2: "It went wrong.", 6: "It turned.", 11: "What you learned."}


def told(paces, words=20, gap=0.4):
    """One sentence of `words` words per pace, in words a minute."""
    out, t = [], 0.0
    for wpm in paces:
        for i in range(words):
            end = t + 60 / wpm
            out.append({"text": "word" + ("." if i == words - 1 else ""), "start": t, "end": end,
                        "filler": False})  # fmt: skip
            t = end
        t += gap
    return out


def story(slow, usual=140):
    return told([slow.get(i, usual) for i in range(12)])


def judge(slow, duration=110.0, picked=WHY, words=None):
    return check_story(PARAMS, words or story(slow), duration, picker=lambda lines: picked)


@pytest.mark.parametrize(
    ("slow", "passed", "landed"),
    [
        ({2: 90, 6: 90, 11: 90}, True, 3),
        ({2: 90, 6: 90}, True, 2),
        ({2: 90}, False, 1),
        ({}, False, 0),
        ({3: 80, 4: 80, 5: 80}, False, 0),  # slow, but not where it mattered
        ({2: 118, 6: 118, 11: 118}, False, 0),  # 15% slower isn't enough
    ],
)
def test_two_of_the_three_moments_have_to_land(slow, passed, landed):
    r = judge(slow)
    assert (r["passed"], r["result"]["landed"]) == (passed, landed)
    assert (r["result"]["slower_pct"] >= 20) == passed  # the headline agrees with the pass


def test_the_result_keeps_the_whole_story_with_the_moments_marked():
    r = judge({2: 90, 6: 90})["result"]
    assert " ".join(p["text"] for p in r["story"]).split() == [w["text"] for w in story({})]
    marked = {i: p["moment"]["landed"] for i, p in enumerate(r["story"]) if "moment" in p}
    assert marked == {2: True, 6: True, 11: False}
    assert r["rest_wpm"] == 140 and r["story"][2]["moment"]["why"] == "It went wrong."


def test_faster_at_every_moment_shows_zero_not_a_minus():
    assert judge({2: 200, 6: 200, 11: 200})["result"]["slower_pct"] == 0


@pytest.mark.parametrize(
    ("words", "duration"), [(None, 80.0), ([], 120.0), (told([140] * 2), 120.0), (told([140] * 5), 120.0)]
)  # fmt: skip
def test_too_little_to_check_isnt_a_fail_and_never_asks_the_ai(words, duration):
    def never(lines):
        raise AssertionError("asked")

    words = story({}) if words is None else words
    assert check_story(PARAMS, words, duration, picker=never)["passed"] is None


def test_phrases_keep_every_word_and_are_long_enough_to_time():
    text = "No. I had one bag. Not two. " + "and then we ran and ran, " * 12 + "The end."
    words = [
        {"text": w, "start": i * 0.4, "end": i * 0.4 + 0.3} for i, w in enumerate(text.split())
    ]
    got = phrases(words)
    assert " ".join(p["text"] for p in got) == " ".join(text.split())
    assert (
        got[0]["text"] == "No. I had one bag. Not two."[:18] + " Not two." or got[0]["words"] >= 5
    )
    assert all(moments.MIN_WORDS - 1 <= p["words"] <= moments.MAX_WORDS + 5 for p in got)


def test_a_long_sentence_without_punctuation_is_still_split():
    words = [{"text": "word", "start": i * 0.4, "end": i * 0.4 + 0.3} for i in range(100)]
    assert max(p["words"] for p in phrases(words)) <= moments.MAX_WORDS


LINES = phrases(story({}))


def answer(*lines):
    return {"moments": [{"line": n, "why": "You lost it \u2014 all of it."} for n in lines]}


def test_the_pick_is_checked():
    assert clean(answer(12, 3, 7), LINES) == dict.fromkeys((2, 6, 11), "You lost it, all of it.")
    for bad in (answer(3, 7), answer(3, 3, 7), answer(3, 7, 99), answer(0, 3, 7), {}):
        with pytest.raises(JudgeError):
            clean(bad, LINES)


def client(*replies):
    left = list(replies)

    def handle(request):
        seen.append(json.loads(request.content))
        code, body = left.pop(0)
        return httpx.Response(code, json={"choices": [{"message": {"content": json.dumps(body)}}]})

    seen: list[dict] = []
    return httpx.Client(transport=httpx.MockTransport(handle)), seen


def test_the_second_model_answers_when_the_first_cant():
    http, seen = client((200, answer(3, 7)), (200, answer(3, 7, 12)))
    assert set(pick(LINES, "key", http)) == {2, 6, 11}
    assert [s["model"] for s in seen] == MODELS
    assert "wpm" not in seen[0]["messages"][1]["content"]  # it never sees the pace


def test_no_answer_is_an_error_to_retry_not_a_result():
    for replies in ([(500, {}), (500, {})], [(429, {}), (429, {})]):
        with pytest.raises(PickError):
            pick(LINES, "key", client(*replies)[0])
    with pytest.raises(PickError):
        pick(LINES)  # no key


def test_only_a_marked_take_is_your_own_story():
    assert is_own({"own": True})
    assert not any(is_own(m) for m in (None, {}, [], {"own": 1}, {"taps": [1.0], "words": [5]}))
