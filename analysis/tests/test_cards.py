"""R5 Rush and Land (#134): words put on the right card, and what passes."""

import json
import re
from pathlib import Path

import pytest

from app.cards import card_paces, read_cards, valid_marks
from app.exercises import check

ROOT = Path(__file__).resolve().parents[2]
SEED = json.loads((ROOT / "supabase/seed/exercises.json").read_text())
PARAMS = next(e for e in SEED if e["id"] == "R5-rush-and-land")["check_params"]
SPEEDS = [c["speed"] for c in PARAMS["cards"]]
MARKS = [30.0, 60, 90, 120, 150, 180, 210]  # eight cards of 30 s


def story(fast, slow, paces=None):
    """Words at a steady pace on each card, with 2 s of quiet after every tap."""
    words = []
    for i, speed in enumerate(SPEEDS):
        step = 60 / (paces or {}).get(i, fast if speed == "fast" else slow)
        t = i * 30 + 2
        while t + step <= (i + 1) * 30:
            words.append({"text": "word", "start": t, "end": t + step, "filler": False})
            t += step
    return words


def judge(words, usual=113.0, marks=MARKS, duration=240.0):
    m = {"cards": card_paces(words, marks, 8), "duration_s": duration}
    exercise = {"check_type": "rush_and_land", "check_params": PARAMS}
    return check(exercise, m, {"wpm": usual} if usual else None)


def test_each_word_goes_on_the_card_that_was_showing():
    cards = card_paces(story(140, 90), MARKS, 8)
    assert [c["wpm"] for c in cards] == [140, 140, 90, 140, 140, 90, 140, 90]


def test_reading_the_next_question_isnt_counted_but_pauses_inside_a_card_are():
    words = [{"start": s, "end": s + 0.5} for s in (5, 6, 7, 8, 13)]
    assert card_paces(words, [30], 2)[0] == {"words": 5, "seconds": 8.5, "wpm": 35}


def test_fillers_take_time_but_arent_words():
    words = [{"start": i, "end": i + 1, "filler": i == 3} for i in range(7)]
    assert card_paces(words, [], 1)[0]["words"] == 6


def test_a_card_with_a_few_words_or_never_reached_has_no_pace():
    words = [{"start": i, "end": i + 0.5} for i in range(4)]
    assert [c["wpm"] for c in card_paces(words, [30.0], 8)] == [None] * 8


@pytest.mark.parametrize(
    ("fast", "slow", "paces", "passed"),
    [
        (140, 90, {}, True),
        (130, 130, {}, False),  # flat
        (113, 60, {}, False),  # dragged: the slow cards slow, the fast ones never fast
        (140, 90, {7: 150}, True),  # one rushed moment is allowed
        (140, 90, {5: 150, 7: 150}, False),  # two aren't
        (140, 111, {}, True),  # 20.7% slower
        (140, 113, {}, False),  # 19.3%
    ],
)
def test_what_passes(fast, slow, paces, passed):
    r = judge(story(fast, slow, paces))
    assert r["passed"] is passed, r["result"]["summary"]
    # The headline number agrees with the slow half of the pass.
    assert (r["result"]["slower_pct"] >= 20) is (r["result"]["landed"] >= 2)


def test_the_tip_names_the_rushed_moment():
    assert "What it taught you" in judge(story(140, 90, {7: 150}))["result"]["tip"]
    assert "Pick up the fast cards" in judge(story(113, 60))["result"]["tip"]


@pytest.mark.parametrize(("usual", "goal"), [(113, 124), (180, 160), (None, 125)])
def test_the_fast_goal_follows_the_usual_pace_up_to_a_limit(usual, goal):
    assert judge(story(165, 90), usual)["result"]["fast_goal_wpm"] == goal


def test_takes_that_cant_be_measured_arent_fails():
    assert judge(story(140, 90), duration=100)["passed"] is None
    assert judge([])["passed"] is None
    exercise = {"check_type": "rush_and_land", "check_params": PARAMS}
    assert check(exercise, {"cards": None, "duration_s": 240})["passed"] is None
    # Out of time on card 5: only one slow card was reached.
    assert judge(story(140, 90)[:200], marks=MARKS[:4])["passed"] is None


WORDS = [70, 70, 30, 70, 70, 30, 70, 30]
TOLD = [30.0, 60, 80, 110, 140, 160, 190]  # fast cards at 140 words a minute, slow ones at 90
STORY = {"taps": TOLD, "words": WORDS}


def judge_marks(heard, marks, duration=210.0):
    m = {**read_cards(heard, marks, 8, duration), "duration_s": duration}
    return check({"check_type": "rush_and_land", "check_params": PARAMS}, m, {"wpm": 113.0})


@pytest.mark.parametrize("heard", [[], story(140, 90)[:3], story(140, 90)[::4]])
def test_the_taps_time_a_story_the_mic_missed_but_it_cant_pass(heard):
    # Silence, the odd word Whisper makes up, or only a quarter of the words.
    r = judge_marks(heard, STORY)
    assert (r["passed"], r["result"]["timed_by"]) == (None, "taps")
    assert "slower_pct" not in r["result"]  # Stage's graph would count it
    assert [c["wpm"] for c in r["result"]["cards"]] == [140, 140, 90, 140, 140, 90, 140, 90]


def test_a_voice_that_was_heard_is_never_timed_by_taps():
    r = judge_marks(story(140, 130), {"taps": MARKS, "words": WORDS}, 240.0)
    assert (r["passed"], r["result"]["timed_by"]) == (False, "voice")


def test_a_shorter_retelling_is_timed_by_the_voice():
    # Flat at 110 words a minute, with 45% of the fast cards' words and 65% of the slow ones'.
    heard, taps, t = [], [], 0.0
    for n, speed in zip(WORDS, SPEEDS, strict=True):
        for _ in range(round(n * (0.45 if speed == "fast" else 0.65))):
            heard.append({"start": t, "end": t + 60 / 110, "filler": False})
            t += 60 / 110
        t += 1
        taps.append(round(t, 2))
    marks = {"taps": taps[:-1], "words": WORDS}
    r = judge_marks(heard, marks, max(t, 120.0))
    assert (r["passed"], r["result"]["timed_by"]) == (False, "voice")
    assert r["result"]["slower_pct"] <= 2


def test_cards_tapped_through_show_no_bars():
    r = judge_marks([], {"taps": [3.0 * i for i in range(1, 8)], "words": WORDS})
    assert r["passed"] is None and "cards" not in r["result"]


def test_stopped_before_the_last_cards_times_only_the_ones_shown():
    cards = read_cards([], {"taps": TOLD[:5], "words": WORDS}, 8, 160.0)["cards"]
    assert [c["wpm"] for c in cards] == [140, 140, 90, 140, 140, 90, None, None]


@pytest.mark.parametrize(
    "bad",
    [None, [1, 2], {"taps": [3, 1], "words": WORDS}, {"taps": [1, "2"], "words": WORDS},
     {"taps": [-1, 2], "words": WORDS}, {"taps": [True, 2], "words": WORDS}, {"taps": [], "words": WORDS},
     {"taps": TOLD}, {"taps": TOLD, "words": WORDS[:3]}, {"taps": TOLD, "words": [0] * 8}],
)  # fmt: skip
def test_marks_the_browser_wrote_wrong_are_ignored(bad):
    assert valid_marks(bad, 8) is None


def test_the_app_shows_the_same_cards():
    ts = (ROOT / "web/src/lib/exercise/rush.ts").read_text()
    shown = re.findall(r'\{ name: "([^"]+)", speed: "(fast|slow)"', ts)
    assert shown == [(c["name"], c["speed"]) for c in PARAMS["cards"]]


def test_every_story_fits_the_cards():
    # Eight parts each. The slow ones are short but long enough to time, and at a good contrast
    # (140 and 95 words a minute) the whole story takes 3 to 4 minutes, inside the 5 minute stop.
    ts = (ROOT / "web/src/lib/exercise/stories.ts").read_text()
    stories = [
        re.findall(r'^      "(.*)",$', block, re.MULTILINE) for block in ts.split("parts: [")[1:]
    ]
    assert len(stories) == 7
    for parts in stories:
        counts = [len(p.split()) for p in parts]
        assert len(counts) == len(SPEEDS), parts[0]
        slow = [n for n, speed in zip(counts, SPEEDS, strict=True) if speed == "slow"]
        assert min(slow) >= 20, parts[0]
        assert 180 <= 60 * ((sum(counts) - sum(slow)) / 140 + sum(slow) / 95) <= 240, parts[0]
