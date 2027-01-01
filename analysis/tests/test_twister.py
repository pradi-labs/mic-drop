"""A1 tongue twister (#123): words right against the twister, pace, and the list the app shows."""

import re
from pathlib import Path

import pytest

from app.exercises import check
from app.twister import NAMES, TWISTERS, compare, words_of

A1 = {"check_type": "tongue_twister",
      "check_params": {"times": 3, "min_share": 0.85, "min_pace_wpm": 110}}  # fmt: skip
SHELLS = TWISTERS[0]


def say(text: str, wpm: int = 130) -> dict:
    return check(A1, {"heard": text, "wpm": wpm})


def test_the_list_is_the_one_the_app_shows():
    ts = Path(__file__).parents[2] / "web/src/lib/stage/twisters.ts"
    assert re.findall(r'^  "(.*)", //', ts.read_text(), re.MULTILINE) == TWISTERS


@pytest.mark.parametrize("twister", TWISTERS)
def test_each_one_said_right_passes_as_itself(twister):
    r = say(" ".join([twister] * 3))
    assert r["passed"] is True and r["result"]["clear_pct"] == 100
    assert r["result"]["twister"] == twister


def test_every_name_is_in_the_list():
    assert NAMES <= {w for t in TWISTERS for w in words_of(t)}


def test_slips_fail_and_are_named():
    slipped = SHELLS.replace("sells", "shells").replace("surely", "sorely")
    r = say(" ".join([slipped] * 3))
    assert r["passed"] is False
    assert r["result"]["missed"] == ["sells", "surely"]
    assert r["result"]["tip"] == "Tripped on: sells, surely. Slow down for those."


def test_slips_at_a_slow_pace_dont_say_to_slow_down():
    slipped = SHELLS.replace("sells", "shells").replace("surely", "sorely")
    r = say(" ".join([slipped] * 3), wpm=85)
    assert r["passed"] is False and r["result"]["tip"] == "Tripped on: sells, surely."


def test_one_slip_in_three_goes_still_passes():
    r = say(f"{SHELLS} {SHELLS} {SHELLS.replace('surely', 'sorely')}")
    assert r["passed"] is True and r["result"]["clear_pct"] < 100


def test_too_slow_or_said_once():
    r = say(" ".join([SHELLS] * 3), wpm=80)
    assert r["passed"] is False and r["result"]["tip"].startswith("Clear, but slow: 80")
    r = say(SHELLS)
    assert r["passed"] is False and r["result"]["tip"] == "Say it 3 times in a row."


@pytest.mark.parametrize(
    ("heard", "twister"),
    [
        ("3 free throws thrilled 33 thoughtful throwers throughout Thursday.", "Three free"),
        ("She sells sea shells by the sea shore, but the shells she sells are surely sea shells",
         "She sells"),
        ("Shaya's chef shouldn't chop such short chunky chilies", "Chaya"),
        ("Tanvi's taxi took 22 tight turns to Data Theater.", "Tanvi"),
        ("Honey never noticed 9 naughty nephews nibbling Nan Khatai.", "Nani"),
    ],
)  # fmt: skip
def test_the_transcripts_own_spellings_count(heard, twister):
    got = compare(" ".join([heard] * 3))
    assert got["twister"].startswith(twister) and got["share"] == 1


def test_nothing_or_something_else():
    assert check(A1, {})["passed"] is None
    assert check(A1, {"heard": "", "wpm": None})["passed"] is None
    assert say("I had lunch with my manager and we talked about the budget")["passed"] is False
