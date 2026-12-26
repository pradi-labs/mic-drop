from datetime import UTC, date, datetime, timedelta

import pytest

from app.focus import first_focus, from_set, local_today, monday, next_metric, run_length

SET = {"id": "rec-1", "user_id": "u1", "kind": "performance"}
BASELINE = {**SET, "kind": "baseline"}
FRI = date(2026, 12, 18)


def week(start: str) -> dict:
    return {"metric": "melody", "start_date": start}


def scores(**kw) -> dict:
    return {name: {"score": s} for name, s in kw.items()}


def history(*rows: tuple[str, int]) -> list[dict]:
    """(metric, days before FRI), newest first."""
    return [{"metric": m, "start_date": (FRI - timedelta(days=d)).isoformat()} for m, d in rows]


def test_weeks_run_monday_to_sunday():
    assert monday(FRI) == date(2026, 12, 14)
    assert monday(date(2026, 12, 14)) == date(2026, 12, 14)  # a Monday is its own week
    assert monday(date(2026, 12, 20)) == date(2026, 12, 14)  # Sunday still belongs to it


def test_the_baseline_starts_the_first_focus_today():
    assert first_focus(BASELINE, "pause", None, FRI) == {
        "user_id": "u1", "metric": "pause", "start_date": "2026-12-18",
        "baseline_recording_id": "rec-1",
    }  # fmt: skip


def test_a_focus_that_has_started_is_kept_by_every_take_but_a_performance():
    for kind in ("baseline", "daily", "performance"):
        assert first_focus({**SET, "kind": kind}, "pause", week("2026-12-14"), FRI) is None
    # A focus from long ago still counts: with no Performance since, it carries on.
    assert first_focus(SET, "pause", week("2026-10-05"), FRI) is None


def test_a_first_take_of_another_scored_kind_also_starts_a_focus():
    # A baseline that failed and was redone as a set: the user still gets a focus now.
    assert first_focus(SET, "rate", None, FRI)["start_date"] == "2026-12-18"


def test_a_performance_picks_the_focus_from_the_same_day():
    # #116: Stage switches at once, not on the next Monday.
    assert from_set(SET, "volume", {}, [], FRI) == {
        "user_id": "u1", "metric": "volume", "start_date": "2026-12-18",
        "baseline_recording_id": "rec-1",
    }  # fmt: skip
    sunday = date(2026, 12, 20)
    assert from_set(SET, "volume", {}, [], sunday)["start_date"] == "2026-12-20"


def test_a_performance_below_8_keeps_the_focus_with_a_row_from_today():
    # #144: Volume scored lower, but Melody hasn't reached 8 yet.
    row = from_set(SET, "volume", scores(melody=7, volume=4), history(("melody", 7)), FRI)
    assert (row["metric"], row["start_date"]) == ("melody", "2026-12-18")
    assert row["baseline_recording_id"] == "rec-1"


@pytest.mark.parametrize(("score", "metric"), [(7, "melody"), (8, "volume"), (10, "volume")])
def test_8_moves_the_focus_to_the_weakest(score, metric):
    assert next_metric("volume", scores(melody=score, volume=4), history(("melody", 7))) == metric


def test_a_focus_the_performance_couldnt_score_is_kept():
    for metrics in (scores(melody=None, volume=4), scores(volume=4)):
        assert next_metric("volume", metrics, history(("melody", 7))) == "melody"


def turns(*runs: tuple[str, int]) -> list[dict]:
    """(metric, rows in a row), newest first, a week apart."""
    names = [m for m, n in runs for _ in range(n)]
    return history(*((m, 7 * (i + 1)) for i, m in enumerate(names)))


@pytest.mark.parametrize(("rows", "metric"), [(1, "melody"), (3, "melody"), (4, "rate")])
def test_the_4th_performance_on_a_metric_moves_it_on(rows, metric):
    # 4 rows: the one that picked Melody and 3 that kept it. This is the 4th Performance on it.
    assert (
        next_metric("melody", scores(melody=3, volume=6, rate=5), turns(("melody", rows))) == metric
    )


def test_a_long_break_uses_up_none_of_the_4():
    rows = history(("melody", 70), ("melody", 77))
    assert next_metric("rate", scores(melody=5, rate=3), rows) == "melody"


def test_the_4th_moves_an_unscored_focus_on_too():
    got = next_metric("rate", scores(melody=None, rate=5), turns(("melody", 4)))
    assert got == "rate"


def test_the_4th_keeps_it_when_the_others_are_all_at_8():
    got = next_metric("melody", scores(melody=6, rate=8, volume=9), turns(("melody", 5)))
    assert got == "melody"


def test_the_4th_moves_to_the_metric_not_worked_on_for_the_longest():
    metrics = scores(pause=3, melody=4, rate=5, volume=6)
    # Never worked on comes first, the weakest of them: Rate, though Pause scores lower.
    assert next_metric("pause", metrics, turns(("melody", 4), ("pause", 4))) == "rate"
    # All had a turn: the one whose turn ended first. Pause's older turn doesn't count.
    past = turns(("melody", 4), ("pause", 4), ("volume", 4), ("rate", 4), ("pause", 4))
    assert next_metric("pause", metrics, past) == "rate"
    # Rate is at 8 now, so Volume is next.
    assert next_metric("pause", {**metrics, **scores(rate=8)}, past) == "volume"


def test_someone_who_doesnt_improve_gets_to_all_five():
    metrics = scores(pause=3, melody=4, rate=5, volume=5, tonality=6)
    rows, seen = turns(("pause", 1)), ["pause"]
    for _ in range(24):
        rows = [{"metric": next_metric("pause", metrics, rows), "start_date": "2026-12-18"}, *rows]
        if rows[0]["metric"] != seen[-1]:
            seen.append(rows[0]["metric"])
    assert seen == ["pause", "melody", "rate", "volume", "tonality", "pause", "melody"]


def test_all_at_8_or_more_still_works_on_the_weakest():
    assert next_metric("rate", scores(melody=9, rate=8), history(("melody", 7))) == "rate"


def test_only_this_run_of_the_metric_counts():
    rows = turns(("melody", 2), ("rate", 1), ("melody", 3))
    assert run_length(rows) == 2
    assert next_metric("rate", scores(melody=5, rate=3), rows) == "melody"


def test_analysing_a_performance_again_never_changes_its_pick():
    metrics = scores(melody=3, volume=6, rate=5)
    for before in (3, 4):  # kept, and moved on
        rows = turns(("melody", before))
        first = from_set(SET, "melody", metrics, rows, FRI)
        assert from_set(SET, "melody", metrics, [first, *rows], FRI) == first


def test_the_baseline_never_picks_a_new_focus_over_one():
    assert from_set(BASELINE, "pause", {}, [], FRI) is None


def test_a_practice_take_from_record_never_picks_a_focus():
    # After the baseline, Record saves takes as `daily`, a video's sound too (#93).
    assert from_set({**SET, "kind": "daily"}, "volume", {}, [], FRI) is None


def test_nothing_from_exercises_mic_checks_or_unscored_takes():
    for kind in ("exercise", "mic_check", "emotion", None):
        rec = {**SET, "kind": kind}
        assert first_focus(rec, "pause", None, FRI) is None
        assert from_set(rec, "pause", {}, [], FRI) is None
    assert first_focus(SET, None, None, FRI) is None  # too short, or nothing scored
    assert from_set(SET, None, {}, [], FRI) is None


def test_today_is_the_users_own_day():
    late = datetime(2026, 12, 17, 20, 0, tzinfo=UTC)  # 1:30 am on the 18th in India
    assert local_today("Asia/Kolkata", late) == date(2026, 12, 18)
    assert local_today("Not/AZone", late) == date(2026, 12, 18)  # falls back to India
