"""Exercise checks (#40, plan 1.5): did this exercise take meet its goal?

Each exercise row names a `check_type` and its `check_params` (seeded in supabase/seed). The
pipeline measures the take (`measures`, see pipeline.exercise_measures) and one function here
compares it with the goal. A check returns {"passed", "result"}; `result` holds the numbers the
exercise screen shows plus `summary`, one plain line ("142 wpm, inside 125 to 155").

passed is None when the take couldn't be measured (no words heard, too little voice): the
streak only counts passed days, and the screen asks for another try instead of saying "failed".
"""

import math
from collections.abc import Callable

from app.twister import compare


def _n(x: float) -> str:
    """1.0 -> "1", 1.5 -> "1.5"."""
    return f"{x:g}"


def _unmeasured(summary: str, **numbers) -> dict:
    return {"passed": None, "result": {**numbers, "summary": summary}}


def wpm_band(params: dict, m: dict, baseline: dict | None = None) -> dict:
    """R1 pace lock: measured wpm between min_wpm and max_wpm."""
    lo, hi, wpm = params["min_wpm"], params["max_wpm"], m.get("wpm")
    if not wpm:
        return _unmeasured("No words heard. Try again a little closer to the mic.")
    passed = lo <= wpm <= hi
    where = "inside" if passed else ("below" if wpm < lo else "above")
    return {
        "passed": passed,
        "result": {"wpm": wpm, "min_wpm": lo, "max_wpm": hi,
                   "summary": f"{wpm} wpm, {where} {lo} to {hi}"},
    }  # fmt: skip


def filler_rate(params: dict, m: dict, baseline: dict | None = None) -> dict:
    """P1 swap the um: fillers per minute at most max_per_min, or under the baseline take's rate
    times or_below_baseline_ratio (half of it)."""
    rate, limit = m.get("fillers_per_min"), params["max_per_min"]
    if rate is None:
        return _unmeasured("No words heard. Try again a little closer to the mic.")
    base = (baseline or {}).get("fillers_per_min")
    ratio = params.get("or_below_baseline_ratio")
    target = round(base * ratio, 1) if base and ratio else None
    under_limit = rate <= limit
    under_target = target is not None and rate <= target
    passed = under_limit or under_target
    # Show only the goal that decides it: the easier of the two.
    if target is not None and target > limit:
        summary = f"{_n(rate)} fillers a minute, goal {_n(target)} or fewer (half your usual)"
    else:
        summary = f"{_n(rate)} fillers a minute, goal {_n(limit)} or fewer"
    return {
        "passed": passed,
        "result": {"fillers_per_min": rate, "fillers": m.get("fillers"), "max_per_min": limit,
                   "baseline_per_min": base, "baseline_target": target, "summary": summary},
    }  # fmt: skip


def pitch_range(params: dict, m: dict, baseline: dict | None = None) -> dict:
    """M1 siren: the high_pct minus the low_pct percentile of pitch, at least min_semitones."""
    lo, hi = m.get(f"pitch_p{params['low_pct']}"), m.get(f"pitch_p{params['high_pct']}")
    goal = params["min_semitones"]
    if lo is None or hi is None:
        return _unmeasured("Not enough voice to follow. Try again, a little louder.")
    span = round(hi - lo, 1)
    passed = span >= goal
    return {
        "passed": passed,
        "result": {"range_st": span, "min_semitones": goal, "voiced_s": m.get("voiced_s"),
                   "summary": f"{_n(span)} semitones of range, goal {_n(goal)} or more"},
    }  # fmt: skip


def end_drop(params: dict, m: dict, baseline: dict | None = None) -> dict:
    """V2 land the last word: average end-of-phrase drop of max_db or less."""
    drop, limit = m.get("end_drop_db"), params["max_db"]
    if drop is None:
        return _unmeasured("Couldn't find the phrase endings. Try again in a quieter spot.")
    passed = drop <= limit
    return {
        "passed": passed,
        "result": {"end_drop_db": drop, "max_db": limit, "phrases": m.get("phrases"),
                   "summary": f"Endings drop {_n(drop)} dB, goal {_n(limit)} dB or less"},
    }  # fmt: skip


# Fewer endings than this and T2 can't tell landing down from luck: unmeasured, not a fail.
MIN_ENDINGS = 5


def falling_endings(params: dict, m: dict, baseline: dict | None = None) -> dict:
    """T2 land it down: min_falling of the script's statements end falling by min_fall_semitones+.

    The goal scales with the endings measured, since the transcript can join or split lines:
    7 of 8 becomes 6 of 6, or 5 of 5."""
    fall = params["min_fall_semitones"]
    endings = [e for e in m.get("endings") or [] if not e["question"] and e["end_st"] is not None]
    if len(endings) < MIN_ENDINGS:
        return _unmeasured("Couldn't hear enough sentence endings. Try again closer to the mic.")
    measured = len(endings)
    statements = params.get("statements") or measured
    need = math.ceil(params["min_falling"] * measured / statements)
    falling = sum(1 for e in endings if e["end_st"] <= -fall)
    return {
        "passed": falling >= need,
        "result": {"falling": falling, "measured": measured, "min_falling": need,
                   "min_fall_semitones": fall,
                   "endings": [{"text": e["text"], "end_st": e["end_st"]} for e in endings],
                   "summary": f"{falling} of {measured} endings landed down, goal {need}"},
    }  # fmt: skip


def tongue_twister(params: dict, m: dict, baseline: dict | None = None) -> dict:
    """A1 tongue twister: min_share of the words right over `times` goes, at min_pace_wpm or more."""
    times, goal, pace_goal = params["times"], params["min_share"], params["min_pace_wpm"]
    said = compare(m.get("heard") or "", times)
    pace = m.get("wpm")
    if said is None or not pace:
        return _unmeasured("No tongue twister heard. Try again a little closer to the mic.")
    clear = math.floor(said["share"] * 100)  # 84.9 isn't 85
    passed = clear >= goal * 100 and pace >= pace_goal
    if said["heard"] < said["words"] * 0.75:
        tip = f"Say it {times} times in a row."
    elif clear < goal * 100:
        tip = f"Tripped on: {', '.join(said['missed'][:3])}."
        if pace >= pace_goal:  # under it, "slow down" would go against the speed goal
            tip += " Slow down for those."
    elif pace < pace_goal:
        tip = f"Clear, but slow: {pace} words a minute. Try it a little faster."
    else:
        tip = f"At {pace} words a minute."
    return {
        "passed": passed,
        "result": {"clear_pct": clear, "min_clear_pct": round(goal * 100), "right": said["right"],
                   "words": said["words"], "pace_wpm": pace, "min_pace_wpm": pace_goal,
                   "missed": said["missed"][:3], "twister": said["twister"], "tip": tip,
                   "summary": f"{clear}% of the words clear. {tip}"},
    }  # fmt: skip


def rush_and_land(params: dict, m: dict, baseline: dict | None = None) -> dict:
    """R5 Rush and Land (#134): the fast cards at least fast_ratio times the speaker's usual pace,
    and min_slow of the slow cards at least min_slower_pct slower than those fast cards.

    Both matter: without the first, dragging the slow cards would be enough. The fast goal stops
    at max_fast_wpm, so someone who already talks fast isn't pushed to gabble."""
    plan, cards = params["cards"], m.get("cards")
    if (m.get("duration_s") or 0) < params["min_s"]:
        return _unmeasured("That was too short to check. Tell the whole story, all eight cards.")
    if not cards:
        return _unmeasured("The card taps didn't save with this take. Try it again.")
    rows = [{"name": p["name"], "speed": p["speed"], "wpm": c["wpm"]}
            for p, c in zip(plan, cards, strict=True)]  # fmt: skip
    fast = [c for p, c in zip(plan, cards, strict=True) if p["speed"] == "fast" and c["wpm"]]
    slow = [r for r in rows if r["speed"] == "slow" and r["wpm"]]
    need = params["min_slow"]
    if m.get("timed_by") == "taps":
        # Nobody was heard, so it can't pass. The bars still show the rhythm of the taps, without
        # the numbers a check gives, which Stage's graph would count.
        out = _unmeasured(
            "We couldn't hear you, so this one doesn't count. Try again closer to the mic."
        )
        if len(fast) >= params["min_fast"] and len(slow) >= need:
            out["result"] |= {"cards": rows, "timed_by": "taps"}
        return out
    if len(fast) < params["min_fast"]:
        return _unmeasured("Couldn't hear enough on the fast cards. Try again closer to the mic.")
    if len(slow) < need:
        return _unmeasured("Too little on the slow cards. Tell each one in full.")

    fast_wpm = round(sum(c["words"] for c in fast) / (sum(c["seconds"] for c in fast) / 60))
    usual = (baseline or {}).get("wpm")
    fast_goal = (
        min(round(usual * params["fast_ratio"]), params["max_fast_wpm"])
        if usual
        else params["default_fast_wpm"]
    )
    goal = params["min_slower_pct"]
    for r in slow:  # 19.9% isn't 20%
        r["slower_pct"] = max(0, math.floor(100 * (fast_wpm - r["wpm"]) / fast_wpm))
    ranked = sorted(slow, key=lambda r: r["slower_pct"], reverse=True)
    # The headline is the one that decides the pass: with 2 of 3 needed, the second best.
    slower = ranked[need - 1]["slower_pct"]
    landed = sum(1 for r in slow if r["slower_pct"] >= goal)
    quick = fast_wpm >= fast_goal
    rushed = ranked[-1]
    if not quick:
        tip = (
            f"Pick up the fast cards: they were at {fast_wpm} words a minute, aim for {fast_goal}."
        )
    elif rushed["slower_pct"] < goal:
        tip = f"You rushed “{rushed['name']}”. Pause before it, then give every word more room."
    else:
        tip = f"Every big moment landed. “{ranked[0]['name']}” was your best."
    return {
        "passed": quick and landed >= need,
        "result": {"slower_pct": slower, "min_slower_pct": goal, "landed": landed,
                   "min_landed": need, "fast_wpm": fast_wpm, "fast_goal_wpm": fast_goal,
                   "usual_wpm": usual, "cards": rows, "timed_by": m.get("timed_by"), "tip": tip,
                   "summary": f"{slower}% slower at your big moments, goal {goal}%. "
                              f"Fast cards at {fast_wpm} words a minute, goal {fast_goal}."},
    }  # fmt: skip


Check = Callable[[dict, dict, dict | None], dict]
CHECKS: dict[str, Check] = {
    "wpm_band": wpm_band,
    "filler_rate": filler_rate,
    "pitch_range": pitch_range,
    "end_drop": end_drop,
    "falling_endings": falling_endings,
    "tongue_twister": tongue_twister,
    "rush_and_land": rush_and_land,
}
# Checks that need no words: the take isn't sent for a transcript (M1 is hummed on "ng").
NO_WORDS = {"pitch_range"}
# Checks where one line is said several times: Whisper stops after the first (app.repeats).
REPEATS = {"tongue_twister"}
# Checks that compare with the focus week's baseline take.
NEEDS_BASELINE = {"filler_rate": "pause"}
# Checks that compare with the speaker's usual pace.
NEEDS_USUAL_PACE = {"rush_and_land"}
# Checks that read the take card by card, so they need when each card was tapped (app.cards).
NEEDS_CARDS = {"rush_and_land"}


def check(exercise: dict, measures: dict, baseline: dict | None = None) -> dict:
    fn = CHECKS.get(exercise["check_type"])
    if fn is None:
        return _unmeasured("This exercise isn't checked automatically yet.")
    return fn(exercise.get("check_params") or {}, measures, baseline)
