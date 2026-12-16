"""Focus week (plan 1.4, workbook p.13): the weakest metric becomes the focus for 7 days.

One thing per week, not a new thing every day: day-to-day scores wobble, so a week that's
running is never changed by later takes. On day 7 or later, the next scored take picks again.
"""

from datetime import date, datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

WEEK_DAYS = 7
SCORED_KINDS = ("baseline", "daily")  # exercises and mic checks never pick a focus
DEFAULT_TZ = "Asia/Kolkata"


def local_today(tz: str | None, now: datetime | None = None) -> date:
    try:
        zone = ZoneInfo(tz or DEFAULT_TZ)
    except (ZoneInfoNotFoundError, ValueError):
        zone = ZoneInfo(DEFAULT_TZ)
    return (now or datetime.now(tz=zone)).astimezone(zone).date()


def running(week: dict | None, today: date) -> bool:
    if not week:
        return False
    days = (today - date.fromisoformat(str(week["start_date"])[:10])).days
    # A start date after today still counts as running: after a timezone change that moves
    # "today" back across midnight, it must not start a second week (#44 review).
    return days < WEEK_DAYS


def new_week(rec: dict, weakest: str | None, latest: dict | None, today: date) -> dict | None:
    """The focus_weeks row to insert after this take, or None to keep things as they are."""
    if rec.get("kind") not in SCORED_KINDS or not weakest or running(latest, today):
        return None
    return {
        "user_id": rec["user_id"],
        "metric": weakest,
        "start_date": today.isoformat(),
        "baseline_recording_id": rec["id"],
    }
