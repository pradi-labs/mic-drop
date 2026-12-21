from datetime import UTC, date, datetime

from app.focus import local_today, monday, next_week, this_week

SET = {"id": "rec-1", "user_id": "u1", "kind": "performance"}
BASELINE = {**SET, "kind": "baseline"}
FRI = date(2026, 12, 18)


def week(start: str) -> dict:
    return {"metric": "melody", "start_date": start}


def test_weeks_run_monday_to_sunday():
    assert monday(FRI) == date(2026, 12, 14)
    assert monday(date(2026, 12, 14)) == date(2026, 12, 14)  # a Monday is its own week
    assert monday(date(2026, 12, 20)) == date(2026, 12, 14)  # Sunday still belongs to it


def test_the_baseline_starts_this_weeks_focus_from_monday():
    assert this_week(BASELINE, "pause", None, FRI) == {
        "user_id": "u1", "metric": "pause", "start_date": "2026-12-14",
        "baseline_recording_id": "rec-1",
    }  # fmt: skip


def test_a_week_that_has_started_never_changes():
    for kind in ("baseline", "daily", "performance"):
        assert this_week({**SET, "kind": kind}, "pause", week("2026-12-14"), FRI) is None
    # A week from long ago still counts: with no Performance since, the focus carries on.
    assert this_week(SET, "pause", week("2026-10-05"), FRI) is None


def test_a_first_take_of_another_scored_kind_also_starts_this_week():
    # A baseline that failed and was redone as a set: the user still gets a focus now.
    assert this_week(SET, "rate", None, FRI)["start_date"] == "2026-12-14"


def test_a_performance_picks_next_weeks_focus():
    assert next_week(SET, "volume", FRI) == {
        "user_id": "u1", "metric": "volume", "start_date": "2026-12-21",
        "baseline_recording_id": "rec-1",
    }  # fmt: skip
    # Monday's and Sunday's sets both pick the following Monday.
    assert next_week(SET, "volume", date(2026, 12, 14))["start_date"] == "2026-12-21"
    assert next_week(SET, "volume", date(2026, 12, 20))["start_date"] == "2026-12-21"


def test_the_baseline_never_picks_next_week():
    assert next_week(BASELINE, "pause", FRI) is None


def test_a_practice_take_from_record_never_picks_next_week():
    # After the baseline, Record saves takes as `daily`, a video's sound too (#93).
    assert next_week({**SET, "kind": "daily"}, "volume", FRI) is None


def test_nothing_from_exercises_mic_checks_or_unscored_takes():
    for kind in ("exercise", "mic_check", "emotion", None):
        rec = {**SET, "kind": kind}
        assert this_week(rec, "pause", None, FRI) is None
        assert next_week(rec, "pause", FRI) is None
    assert this_week(SET, None, None, FRI) is None  # too short, or nothing scored
    assert next_week(SET, None, FRI) is None


def test_today_is_the_users_own_day():
    late = datetime(2026, 12, 17, 20, 0, tzinfo=UTC)  # 1:30 am on the 18th in India
    assert local_today("Asia/Kolkata", late) == date(2026, 12, 18)
    assert local_today("Not/AZone", late) == date(2026, 12, 18)  # falls back to India
