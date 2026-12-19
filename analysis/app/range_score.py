"""Scoring an Emotion range session (#70), once its neutral take and all 3 emotion takes are in.

Each take was measured when it arrived (emotion_takes.features). Here: the change from the
neutral take for each emotion, how well it matched the emotion's reference profile, how
different the 3 were (distinctness), then one judge call, then the blend and the Range score.

Safe to call any number of times, from the last take's /analyze and from POST /emotion/score:
- a session missing takes stays "recording" and says which are missing;
- a done session returns what it saved;
- only one run scores at a time: it claims the session (status "scoring") with a conditional
  update, and a claim older than STALE_CLAIM_S can be taken over (the run died);
- when the judge can't answer, the session is "failed" with the reason ("back tomorrow"), and
  a later call scores it from the saved features: the audio is long gone by then.
A pass (Range score at or above the exercise's pass_range) counts for the streak through
exercise_sessions, like any other exercise.
"""

import logging
from collections.abc import Callable
from datetime import UTC, datetime, timedelta

import numpy as np

from app.focus import local_today
from app.metrics import emotion as em
from app.metrics.emotion_judge import judge as llm_judge
from app.metrics.emotion_ml import label_score
from app.store import Store, StoreError

log = logging.getLogger("analysis")

EXERCISE_ID = "T5-emotion-range"
DEFAULT_PASS_RANGE = 6
STALE_CLAIM_S = 120  # a scoring run takes seconds; one this old died
# How each emotion's score is made, out of 10. "measured" is the profile match x 10. The ML
# model is off in v1 (metrics/emotion_ml.py), so it has no weight yet. Missing parts drop out
# and the rest are scaled up, so a take is never marked down for what we couldn't measure.
BLEND = {"llm": 0.7, "measured": 0.3, "ml": 0.0}
# The Range score: the average emotion score, plus how different the 3 sounded.
RANGE_WEIGHTS = {"mean": 0.7, "distinctness": 0.3}

Judge = Callable[[dict, list[dict], dict], dict]


def blend(llm: float | None, match: float | None, ml: float | None) -> int | None:
    parts = {"llm": llm, "measured": None if match is None else 10 * match, "ml": ml}
    got = {k: v for k, v in parts.items() if v is not None and BLEND[k] > 0}
    if "llm" not in got:
        return None  # the judge is the score; measurements alone only support it
    total = sum(BLEND[k] for k in got)
    return int(np.clip(round(sum(BLEND[k] * v for k, v in got.items()) / total), 0, 10))


def range_score(scores: list[int], distinct: int | None) -> int:
    mean = float(np.mean(scores))
    if distinct is None:
        return round(mean)
    w = RANGE_WEIGHTS
    return int(np.clip(round(w["mean"] * mean + w["distinctness"] * distinct), 0, 10))


def latest_takes(takes: list[dict]) -> dict[str, dict]:
    """The newest take per emotion: a redo replaces the take before it. Ordered by when the take
    was recorded, not when it was measured, since a slow earlier take can finish after its redo."""
    out: dict[str, dict] = {}
    for t in sorted(takes, key=lambda t: t.get("recorded_at") or t.get("created_at") or ""):
        out[t["emotion"]] = t
    return out


def state(session: dict, missing: list[str] | None = None) -> dict:
    """What the app needs to show a session."""
    return {
        "session_id": session["id"],
        "status": session["status"],
        "range_score": session.get("range_score"),
        "distinctness": session.get("distinctness"),
        "result": session.get("result"),
        "error": session.get("error"),
        **({"missing": missing} if missing else {}),
    }


def score_session(
    store: Store,
    session_id: str,
    judge: Judge = llm_judge,
    now: datetime | None = None,
) -> dict | None:
    """The session's state after trying to score it; None if there's no such session.
    Raises StoreError when the database can't be reached before the claim."""
    session = store.get_emotion_session(session_id)
    if session is None:
        return None
    if session["status"] == "done":
        return state(session)
    takes = latest_takes(store.get_emotion_takes(session_id))
    missing = [e for e in ["neutral", *session["emotions"]] if e not in takes]
    if missing:
        return state(session, missing)

    now = now or datetime.now(UTC)
    stale = (now - timedelta(seconds=STALE_CLAIM_S)).strftime("%Y-%m-%dT%H:%M:%SZ")
    if not store.claim_emotion_session(session_id, now.strftime("%Y-%m-%dT%H:%M:%SZ"), stale):
        return state(store.get_emotion_session(session_id) or session)  # another run has it

    try:
        return _score(store, session, takes, judge)
    except Exception as e:
        # Never leave the session claimed: say what happened, and let Retry score it later.
        log.exception("emotion session %s", session_id)
        what = "couldn't save the result" if isinstance(e, StoreError) else "scoring failed"
        try:
            store.update_emotion_session(
                session_id, {"status": "failed", "error": what, "scoring_started_at": None}
            )
        except StoreError:
            log.error("emotion session %s: couldn't mark it failed", session_id)
        return {**state(session), "status": "failed", "error": what}


def _score(store: Store, session: dict, takes: dict[str, dict], judge: Judge) -> dict:
    from app.pipeline import ANALYZER_VERSION  # here, so importing this module stays light

    sid = session["id"]
    rows = {e["id"]: e for e in store.get_emotions(session["emotions"])}
    neutral = takes["neutral"]["features"] or {}
    judged: list[dict] = []
    for eid in session["emotions"]:
        e = rows[eid]
        d = em.deltas(neutral, takes[eid]["features"] or {})
        judged.append({
            "id": eid, "label": e["label"], "cue": e["cue"], "profile": e["reference_profile"],
            "ml_label": e.get("ml_label"), "deltas": d,
            "match": em.profile_match(d, e["reference_profile"]),
        })  # fmt: skip
    spread = em.distinctness({t["id"]: t["deltas"] for t in judged})

    verdict = judge(neutral, judged, spread)
    if verdict.get("emotions") is None:
        status = verdict.get("status") or "couldn't judge this time"
        store.update_emotion_session(
            sid, {"status": "failed", "error": status, "scoring_started_at": None}
        )
        return {**state(session), "status": "failed", "error": status}

    per = []
    for t in judged:
        v = verdict["emotions"][t["id"]]
        ml = label_score(takes[t["id"]].get("ml"), t["ml_label"])
        match = t["match"]["match"]
        per.append({
            "id": t["id"], "label": t["label"],
            "score": blend(v["score"], match, ml),
            "llm": v["score"], **({"capped_from": v["capped_from"]} if "capped_from" in v else {}),
            "measured": None if match is None else round(10 * match, 1),
            "ml": ml,
            "reason": v["reason"], "try": v["try"],
            "deltas": t["deltas"], "profile_features": t["match"]["features"],
        })  # fmt: skip
    total = range_score([p["score"] for p in per], spread["score"])
    result = {
        "emotions": per,
        "distinctness": {"score": spread["score"], "closest": spread["closest"]},
        "neutral": {k: neutral.get(k) for k in ("pitch_median_hz", "rate_sps", "energy_db")},
        "judge_model": verdict.get("model"),
        "blend": BLEND,
    }
    for p in per:
        store.update_emotion_take(
            takes[p["id"]]["recording_id"], {"score": p["score"], "detail": {"reason": p["reason"]}}
        )
    _save_streak(store, session, takes["neutral"]["recording_id"], total)
    done = {
        "status": "done", "range_score": total, "distinctness": spread["score"],
        "result": result, "error": None, "analyzer_version": ANALYZER_VERSION,
    }  # fmt: skip
    store.update_emotion_session(sid, done)
    return state({**session, **done})


def _save_streak(store: Store, session: dict, neutral_recording: str, total: int) -> None:
    """The day's exercise row, keyed on the neutral take, so a retry overwrites it."""
    ex = store.get_exercise(EXERCISE_ID)
    if ex is None:  # the seed isn't applied: the session still scores, it just can't count yet
        log.error(
            "emotion session %s: no %s exercise, streak not saved", session["id"], EXERCISE_ID
        )
        return
    pass_range = (ex.get("check_params") or {}).get("pass_range", DEFAULT_PASS_RANGE)
    passed = total >= pass_range
    store.save_exercise_session({
        "user_id": session["user_id"],
        "exercise_id": EXERCISE_ID,
        "recording_id": neutral_recording,
        # The day you practised (set by the browser), not the scoring day: a Retry the next day,
        # after the judge was out of quota, still counts for the day of the session.
        "local_date": session.get("local_date")
        or local_today(store.get_timezone(session["user_id"])).isoformat(),
        "passed": passed,
        "result": {
            "summary": f"Range {total} out of 10. " + ("Passed." if passed else f"Goal: {pass_range}."),
            "range_score": total,
            "emotion_session_id": session["id"],
        },
    })  # fmt: skip
