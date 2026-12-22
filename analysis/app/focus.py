"""Focus (#83, #116): one metric to work on, for 7 days from the take that picked it.

- The first scored take (the baseline) picks the first focus, from that day.
- Each Performance picks the next one at once: its weakest metric, from the day it was taken.
  The web app opens the next Performance 7 days after the last, so a focus runs at least 7
  days. With no Performance since, the focus carries on.
- Practice takes, exercises and mic checks never change it.

Every read of "the focus" takes the newest row that has started: start_date on or before today.
Rows saved before #116 can start on a later Monday; those still wait for their day.
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

SCORED_KINDS = ("baseline", "daily", "performance")  # exercises and mic checks never pick one
# After the first, only a Performance picks the focus. A take from Record after the baseline is saved as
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


def first_focus(rec: dict, weakest: str | None, current: dict | None, today: date) -> dict | None:
    """The first focus, from today, when the user has none yet (the baseline, or a first take
    that came in as another scored kind). `current` is the newest focus that has started."""
    if rec.get("kind") not in SCORED_KINDS or not weakest or current:
        return None
    return _row(rec, weakest, today)


def from_set(rec: dict, weakest: str | None, today: date) -> dict | None:
    """The focus a Performance picks, from today (#116). Saved over any row for the same day."""
    if rec.get("kind") not in SET_KINDS or not weakest:
        return None
    return _row(rec, weakest, today)
