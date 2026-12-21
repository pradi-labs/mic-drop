from datetime import UTC, date, datetime

from app.focus import first_focus, from_set, local_today, monday

SET = {"id": "rec-1", "user_id": "u1", "kind": "performance"}
BASELINE = {**SET, "kind": "baseline"}
FRI = date(2026, 12, 18)


def week(start: str) -> dict:
    return {"metric": "melody", "start_date": start}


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
    assert from_set(SET, "volume", FRI) == {
        "user_id": "u1", "metric": "volume", "start_date": "2026-12-18",
        "baseline_recording_id": "rec-1",
    }  # fmt: skip
    assert from_set(SET, "volume", date(2026, 12, 20))["start_date"] == "2026-12-20"  # a Sunday


def test_the_baseline_never_picks_a_new_focus_over_one():
    assert from_set(BASELINE, "pause", FRI) is None


def test_a_practice_take_from_record_never_picks_a_focus():
    # After the baseline, Record saves takes as `daily`, a video's sound too (#93).
    assert from_set({**SET, "kind": "daily"}, "volume", FRI) is None


def test_nothing_from_exercises_mic_checks_or_unscored_takes():
    for kind in ("exercise", "mic_check", "emotion", None):
        rec = {**SET, "kind": kind}
        assert first_focus(rec, "pause", None, FRI) is None
        assert from_set(rec, "pause", FRI) is None
    assert first_focus(SET, None, None, FRI) is None  # too short, or nothing scored
    assert from_set(SET, None, FRI) is None


def test_today_is_the_users_own_day():
    late = datetime(2026, 12, 17, 20, 0, tzinfo=UTC)  # 1:30 am on the 18th in India
    assert local_today("Asia/Kolkata", late) == date(2026, 12, 18)
    assert local_today("Not/AZone", late) == date(2026, 12, 18)  # falls back to India
