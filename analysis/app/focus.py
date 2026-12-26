"""Focus (#83, #116, #144): one metric to work on until a Performance scores it 8.

- The first scored take (the baseline) picks the first focus, from that day.
- Each Performance then keeps it or moves it, from the day it was taken. Below 8 on the focus:
  keep it. At 8 or more: that Performance's weakest metric.
- The 4th Performance on one metric moves it on even below 8, so nobody gets stuck. It goes to the
  metric they haven't worked on for the longest, so someone who isn't improving still gets to all
  five. It stays if the others are all at 8 or more.
- Performances are counted, not weeks: a long break uses up none of the 4.
- Every Performance saves a row, so the web app counts 7 days from the last one either way. The
  same metric in a row is one run.
- Practice takes, exercises and mic checks never change it.

Every read of "the focus" takes the newest row that has started: start_date on or before today.
Rows saved before #116 can start on a later Monday; those still wait for their day.
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.pipeline import TIE_ORDER
from app.pipeline import weakest as weakest_of

SCORED_KINDS = ("baseline", "daily", "performance")  # exercises and mic checks never pick one
# After the first, only a Performance picks the focus. A take from Record after the baseline is saved as
# `daily` (recorded or from a video, #93): practice, so it never overrides the Performance's pick.
SET_KINDS = ("performance",)
DEFAULT_TZ = "Asia/Kolkata"
MOVE_ON_SCORE = 8  # a Performance that scores the focus this or more moves it on (#144)
MAX_PERFORMANCES = 4  # on one metric, then the next one even below the score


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


def run_length(history: list[dict]) -> int:
    """How many rows in a row have the current focus: the one that picked it, and one for each
    Performance that kept it. `history` is the started focus rows, newest first, not empty."""
    metric = history[0]["metric"]
    return next((i for i, row in enumerate(history) if row["metric"] != metric), len(history))


def longest_ago(metrics: dict[str, dict], history: list[dict]) -> str | None:
    """Of the metrics scored below 8, the one not worked on for the longest: the weakest of those
    never worked on, then the one whose last turn ended first."""
    below = {
        name: m
        for name, m in metrics.items()
        if name in TIE_ORDER and m.get("score") is not None and m["score"] < MOVE_ON_SCORE
    }
    worked = [row["metric"] for row in history]
    never = {name: m for name, m in below.items() if name not in worked}
    return weakest_of(never) or max(below, key=worked.index, default=None)


def next_metric(weakest: str, metrics: dict[str, dict], history: list[dict]) -> str:
    """What to work on after a Performance (#144): the same metric, or the next one."""
    if not history:
        return weakest
    current = history[0]["metric"]
    score = (metrics.get(current) or {}).get("score")
    if score is not None and score >= MOVE_ON_SCORE:
        return weakest
    if run_length(history) >= MAX_PERFORMANCES:
        others = {name: m for name, m in metrics.items() if name != current}
        return longest_ago(others, history) or current
    return current  # below 8, or this Performance couldn't score it


def from_set(
    rec: dict, weakest: str | None, metrics: dict[str, dict], history: list[dict], today: date
) -> dict | None:
    """The focus after a Performance, from today (#116). Saved over any row for the same day."""
    if rec.get("kind") not in SET_KINDS or not weakest:
        return None
    # Analysed again: it keeps its pick, and doesn't count as one more Performance.
    own = next((r for r in history if r.get("baseline_recording_id") == rec["id"]), None)
    return _row(rec, own["metric"] if own else next_metric(weakest, metrics, history), today)
