"""Focus week (#83, design v2): one metric to work on, for a Monday-to-Sunday week.

- Week 1: the first scored take (the baseline) picks this week's focus, from this Monday.
- After that, each week's Performance picks next week's: its weakest metric, from next Monday.
  The newest set of the week wins. With no set in a week, the focus carries on.
- A week that has started never changes.

So a row can start in the future (next Monday). Every read of "this week's focus" takes the
newest row that has started: start_date on or before today.
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

SCORED_KINDS = ("baseline", "daily", "performance")  # exercises and mic checks never pick one
# Only a Performance picks next week's focus. A take from Record after the baseline is saved as
# `daily` (recorded or from a video, #93): practice, so it never overrides the Performance's pick.
SET_KINDS = ("performance",)
DEFAULT_TZ = "Asia/Kolkata"


def local_today(tz: str | None, now: datetime | None = None) -> date:
    try:
        zone = ZoneInfo(tz or DEFAULT_TZ)
    except (ZoneInfoNotFoundError, ValueError):
        zone = ZoneInfo(DEFAULT_TZ)
    return (now or datetime.now(tz=zone)).astimezone(zone).date()


def monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def _row(rec: dict, metric: str, start: date) -> dict:
    return {
        "user_id": rec["user_id"],
        "metric": metric,
        "start_date": start.isoformat(),
        "baseline_recording_id": rec["id"],
    }


def this_week(rec: dict, weakest: str | None, current: dict | None, today: date) -> dict | None:
    """This week's row, when the user has no focus at all yet (the baseline, or a first take
    that came in as another scored kind). `current` is the newest week that has started."""
    if rec.get("kind") not in SCORED_KINDS or not weakest or current:
        return None
    return _row(rec, weakest, monday(today))


def next_week(rec: dict, weakest: str | None, today: date) -> dict | None:
    """Next week's row, from a weekly set. Saved over any earlier set's for the same Monday."""
    if rec.get("kind") not in SET_KINDS or not weakest:
        return None
    return _row(rec, weakest, monday(today) + timedelta(days=7))
