"""Focus (#83, #116, #144): one metric to work on until a Performance scores it 8.

- The first scored take (the baseline) picks the first focus, from that day.
- Each Performance then keeps it or moves it, from the day it was taken. Below 8 on the focus:
  keep it. At 8 or more: that Performance's weakest metric. After 4 weeks on one metric it moves
  to the weakest of the others, so nobody gets stuck, unless they're all at 8 or more.
- Every Performance saves a row, so the web app counts 7 days from the last one either way. The
  same metric in a row is one run, and the 4 weeks count from the run's first day.
- Practice takes, exercises and mic checks never change it.

Every read of "the focus" takes the newest row that has started: start_date on or before today.
Rows saved before #116 can start on a later Monday; those still wait for their day.
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.pipeline import weakest as weakest_of

SCORED_KINDS = ("baseline", "daily", "performance")  # exercises and mic checks never pick one
# After the first, only a Performance picks the focus. A take from Record after the baseline is saved as
# `daily` (recorded or from a video, #93): practice, so it never overrides the Performance's pick.
SET_KINDS = ("performance",)
DEFAULT_TZ = "Asia/Kolkata"
MOVE_ON_SCORE = 8  # a Performance that scores the focus this or more moves it on (#144)
MAX_FOCUS_DAYS = 28  # 4 weeks on one metric, then the next one even below the score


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


def run_start(history: list[dict]) -> date:
    """The first day of the current focus: back through the rows in a row with its metric.
    `history` is the started focus rows, newest first, and not empty."""
    start = history[0]["start_date"]
    for row in history:
        if row["metric"] != history[0]["metric"]:
            break
        start = row["start_date"]
    return date.fromisoformat(start[:10])


def next_metric(weakest: str, metrics: dict[str, dict], history: list[dict], today: date) -> str:
    """What to work on after a Performance (#144): the same metric, or the next one."""
    if not history:
        return weakest
    current = history[0]["metric"]
    score = (metrics.get(current) or {}).get("score")
    if score is not None and score >= MOVE_ON_SCORE:
        return weakest
    if (today - run_start(history)).days >= MAX_FOCUS_DAYS:
        others = {
            name: m
            for name, m in metrics.items()
            if name != current and m.get("score") is not None and m["score"] < MOVE_ON_SCORE
        }
        return weakest_of(others) or current
    return current  # below 8, or this Performance couldn't score it


def from_set(
    rec: dict, weakest: str | None, metrics: dict[str, dict], history: list[dict], today: date
) -> dict | None:
    """The focus after a Performance, from today (#116). Saved over any row for the same day."""
    if rec.get("kind") not in SET_KINDS or not weakest:
        return None
    return _row(rec, next_metric(weakest, metrics, history, today), today)
