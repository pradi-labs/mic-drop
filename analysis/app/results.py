"""Turn the pipeline's result into the rows the app reads (#22, plan 1.3 step 10).

The contract with the scorecard (web/) is these two tables:
  analyses: one row per take. transcript (words with filler and kind), features (everything that
            isn't one metric's own numbers), pitch_track (semitones every 20 ms), analyzer_version.
  scores:   one row per metric. score, value (the headline number), basis, detail (the metric's
            numbers and deductions).
"""

METRICS = ("rate", "pause", "melody", "volume", "tonality")

# The headline number shown next to each score.
VALUE_KEYS = {
    "rate": "wpm",
    "pause": "fillers_per_min",
    "melody": "spread",
    "volume": "end_drop_db",
}


def to_rows(recording_id: str, user_id: str, result: dict) -> tuple[dict, list[dict]]:
    """(analyses row, scores rows). A too-short take gets the transcript and no scores."""
    metrics = result.get("metrics") or {}
    melody = dict(metrics.get("melody") or {})
    pitch = melody.pop("track", None)

    features = {
        k: v for k, v in result.items() if k not in ("transcript", "metrics", "analyzer_version")
    }
    features["too_short"] = bool(result.get("too_short"))
    analysis = {
        "recording_id": recording_id,
        "user_id": user_id,
        "transcript": result.get("transcript"),
        "features": features,
        "pitch_track": pitch,
        "analyzer_version": result["analyzer_version"],
    }
    if features["too_short"]:
        return analysis, []

    scores = []
    for metric in METRICS:
        m = melody if metric == "melody" else dict(metrics.get(metric) or {})
        score = m.pop("score", None)
        key = VALUE_KEYS.get(metric)
        scores.append(
            {
                "recording_id": recording_id,
                "user_id": user_id,
                "metric": metric,
                "score": score,
                "value": m.get(key) if key else None,
                "basis": "judgement" if metric == "tonality" else "measured",
                # Tonality is Thursday's #23; until then its row says so instead of being missing.
                "detail": m or ({"status": "not built yet"} if metric == "tonality" else {}),
            }
        )
    return analysis, scores
