"""Re-score takes saved on the old 0 to 5 scale (#57), from the numbers each scores row kept.

The measured metrics are recomputed with today's bands from `detail`, so they match what a new
take would get. Tonality was an LLM judgement and its inputs (the sentence rows) weren't saved,
so the old score is doubled and capped at 8 (a 10 is near-perfect only, and nobody earned that
on a 5-point scale), with the flat-voice cap of 4 kept. Its `detail` says it was re-scored.

    python -m app.rescore scores.csv > rescore.sql

scores.csv: recording_id,metric,score,detail (detail as JSON), from
    select recording_id, metric, score, detail from scores where score is not null
"""

import csv
import json
import sys

from app.metrics import melody, pause, rate, tonality, volume

TONALITY_RESCORED_MAX = 8


def _pause(d: dict) -> int:
    old = d.get("deductions") or {}
    deductions = (
        pause._filler_deduction(d["fillers_per_min"])
        + pause._purposeful_deduction(d["purposeful_per_min"])
        # Placement and hesitation follow the same rules as before; only their weight changed.
        + (pause.PLACEMENT_DEDUCTION if old.get("placement") else 0)
        + (pause.HESITATION_DEDUCTION if old.get("hesitation") else 0)
    )
    return max(0, pause.SCORE_MAX - deductions)


def new_score(metric: str, old: int, detail: dict) -> tuple[int, dict | None]:
    """(new score, new detail or None when unchanged)."""
    if metric == "rate":
        return rate.score_for(detail["wpm"]), None
    if metric == "melody":
        return melody.score_for(detail["spread"]), None
    if metric == "volume":
        return volume.end_drop_points(detail["end_drop_db"]) + volume.variety_points(
            detail["variety_db"]
        ), None
    if metric == "pause":
        return _pause(detail), None
    if metric == "tonality":
        score = min(old * 2, TONALITY_RESCORED_MAX)
        spread = detail.get("pitch_spread")
        if spread is not None and spread < tonality.FLAT_ST:
            score = min(score, tonality.FLAT_MAX_SCORE)
        new_detail = {**detail, "rescored_from": old}
        if detail.get("capped_from") is not None:  # what the judge said, on the new scale too
            new_detail["capped_from"] = detail["capped_from"] * 2
        return score, new_detail
    raise ValueError(f"unknown metric {metric!r}")


def _sql_str(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def statements(rows) -> list[str]:
    out = []
    for row in rows:
        if row["score"] in ("", None, "NULL"):
            continue
        detail = json.loads(row["detail"])
        score, new_detail = new_score(row["metric"], int(row["score"]), detail)
        sets = f"score = {score}"
        if new_detail is not None:
            sets += f", detail = {_sql_str(json.dumps(new_detail))}::jsonb"
        out.append(
            f"update public.scores set {sets} where recording_id = {_sql_str(row['recording_id'])}"
            f" and metric = {_sql_str(row['metric'])};  -- was {row['score']}"
        )
    return out


def main(path: str) -> None:
    with open(path, newline="") as f:
        lines = statements(csv.DictReader(f))
    print("begin;")
    print("\n".join(lines))
    print("commit;")


if __name__ == "__main__":
    main(sys.argv[1])
