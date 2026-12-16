from datetime import UTC, date, datetime

from app.focus import local_today, new_week, running

REC = {"id": "rec-1", "user_id": "u1", "kind": "daily"}
TODAY = date(2026, 12, 18)


def week(start: str) -> dict:
    return {"metric": "melody", "start_date": start}


def test_first_scored_take_starts_a_week_on_its_weakest():
    assert new_week(REC, "pause", None, TODAY) == {
        "user_id": "u1", "metric": "pause", "start_date": "2026-12-18",
        "baseline_recording_id": "rec-1",
    }  # fmt: skip


def test_a_running_week_is_kept_through_day_7():
    for start in ("2026-12-18", "2026-12-15", "2026-12-12"):  # day 1, day 4, day 7
        assert running(week(start), TODAY)
        assert new_week(REC, "pause", week(start), TODAY) is None


def test_after_7_days_the_next_scored_take_picks_again():
    assert not running(week("2026-12-11"), TODAY)  # started 7 days ago: day 8
    assert new_week(REC, "rate", week("2026-12-11"), TODAY)["metric"] == "rate"


def test_no_week_from_exercises_mic_checks_or_unscored_takes():
    for kind in ("exercise", "mic_check", None):
        assert new_week({**REC, "kind": kind}, "pause", None, TODAY) is None
    assert new_week(REC, None, None, TODAY) is None  # too short, or nothing scored
    assert new_week({**REC, "kind": "baseline"}, "volume", None, TODAY)["metric"] == "volume"


def test_today_is_the_users_own_day():
    late = datetime(2026, 12, 17, 20, 0, tzinfo=UTC)  # 1:30 am on the 18th in India
    assert local_today("Asia/Kolkata", late) == date(2026, 12, 18)
    assert local_today("America/New_York", late) == date(2026, 12, 17)
    assert local_today("Not/AZone", late) == date(2026, 12, 18)  # falls back to India


def test_a_start_date_after_today_still_counts_as_running():
    # A timezone change can move "today" back across midnight: no second week.
    assert running(week("2026-12-19"), TODAY)
    assert new_week(REC, "rate", week("2026-12-19"), TODAY) is None
