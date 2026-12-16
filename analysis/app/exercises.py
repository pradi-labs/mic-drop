"""Exercise checks (#40, plan 1.5): did this exercise take meet its goal?

Each exercise row names a `check_type` and its `check_params` (seeded in supabase/seed). The
pipeline measures the take (`measures`, see pipeline.exercise_measures) and one function here
compares it with the goal. A check returns {"passed", "result"}; `result` holds the numbers the
exercise screen shows plus `summary`, one plain line ("142 wpm, inside 125 to 155").

passed is None when the take couldn't be measured (no words heard, too little voice): the
streak only counts passed days, and the screen asks for another try instead of saying "failed".
"""

from collections.abc import Callable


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
    summary = f"{_n(rate)} fillers a minute, goal {_n(limit)} or fewer"
    if target is not None:
        summary += f" or half your baseline ({_n(target)})"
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
        return _unmeasured("Not enough voice to follow. Hum the siren a little louder.")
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


def falling_endings(params: dict, m: dict, baseline: dict | None = None) -> dict:
    """T2 land it down: at least min_falling statements end falling by min_fall_semitones+."""
    need, fall = params["min_falling"], params["min_fall_semitones"]
    endings = [e for e in m.get("endings") or [] if not e["question"] and e["end_st"] is not None]
    if not endings:
        return _unmeasured("Couldn't hear the sentence endings. Try again closer to the mic.")
    falling = sum(1 for e in endings if e["end_st"] <= -fall)
    passed = falling >= need
    return {
        "passed": passed,
        "result": {"falling": falling, "measured": len(endings), "min_falling": need,
                   "min_fall_semitones": fall,
                   "endings": [{"text": e["text"], "end_st": e["end_st"]} for e in endings],
                   "summary": f"{falling} of {len(endings)} endings landed down, goal {need}"},
    }  # fmt: skip


Check = Callable[[dict, dict, dict | None], dict]
CHECKS: dict[str, Check] = {
    "wpm_band": wpm_band,
    "filler_rate": filler_rate,
    "pitch_range": pitch_range,
    "end_drop": end_drop,
    "falling_endings": falling_endings,
}
# Checks that need no words: the take isn't sent for a transcript (M1 is hummed on "ng").
NO_WORDS = {"pitch_range"}
# Checks that compare with the focus week's baseline take.
NEEDS_BASELINE = {"filler_rate": "pause"}


def check(exercise: dict, measures: dict, baseline: dict | None = None) -> dict:
    fn = CHECKS.get(exercise["check_type"])
    if fn is None:
        return _unmeasured("This exercise isn't checked automatically yet.")
    return fn(exercise.get("check_params") or {}, measures, baseline)
