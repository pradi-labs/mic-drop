"""Mic Drop analysis service.

/analyze downloads the temporary copy, converts it to 16 kHz mono WAV, measures the real
duration, runs the analysis pipeline (#13, with the prompt and 5 words for Tonality, #23), saves the `analyses` row and the `scores` rows (#22),
marks the take done and only then deletes the temporary copy. An exercise take (#40) saves no
scores: its check's pass or fail goes to `exercise_sessions` instead. An Emotion range take (#70)
saves its measured features to `emotion_takes`; the last one in scores the session
(app/range_score.py), and POST /emotion/score retries that. The browser never calls this
directly: the Next.js routes /api/analyze and /api/emotion/score forward requests and add
ANALYSIS_TOKEN.
"""

import hmac
import json
import logging
import os
import tempfile
import time
import uuid
from collections.abc import Callable
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel

from app import moments, range_score, reminders
from app.audio import AudioError, to_wav, wav_duration
from app.cards import read_cards
from app.exercises import NEEDS_BASELINE, NEEDS_CARDS, NEEDS_USUAL_PACE, check
from app.focus import SCORED_KINDS, SET_KINDS, first_focus, from_set, local_today
from app.metrics import emotion as em
from app.metrics import emotion_ml
from app.pipeline import ANALYZER_VERSION, analyze_wav
from app.results import to_rows
from app.store import Store, StoreError, store_from_env
from app.transcribe import TranscribeError

# Shortest take worth converting. The app asks for 30 s; this only stops empty files.
MIN_AUDIO_SECONDS = 1.0
# An Emotion range take with less speech than this was a mis-tap or silence: redo it.
MIN_EMOTION_SPEECH_S = 3.0

log = logging.getLogger("analysis")
app = FastAPI(title="Mic Drop analysis", version=ANALYZER_VERSION)


def require_token(
    authorization: str = Header(default=""),
    x_analysis_token: str = Header(default=""),
) -> None:
    # While the Space is private, Hugging Face needs its own token in Authorization, so the
    # web app sends ours in X-Analysis-Token instead. Without that header, Authorization is ours.
    expected = os.environ.get("ANALYSIS_TOKEN", "")
    given = x_analysis_token.strip() or authorization.removeprefix("Bearer ").strip()
    if not expected or not hmac.compare_digest(given, expected):
        raise HTTPException(status_code=401, detail="bad or missing token")


def get_store() -> Store:
    try:
        return store_from_env()
    except StoreError as e:
        log.error("%s", e)
        raise HTTPException(status_code=503, detail="The analysis service isn't set up yet.")


Analyzer = Callable[..., dict]  # analyze_wav(wav, context=...)


def get_analyzer() -> Analyzer:
    return analyze_wav


def measure_emotion(wav: Path, sentences: int, syllables: int | None) -> dict:
    return {"features": em.features(wav, sentences, syllables), "ml": emotion_ml.classify(wav)}


def get_emotion_measurer() -> Analyzer:
    return measure_emotion


def get_emotion_judge() -> range_score.Judge:
    return range_score.llm_judge


def get_push_sender() -> reminders.Sender:
    return reminders.send_push


class AnalyzeRequest(BaseModel):
    recording_id: str


class EmotionScoreRequest(BaseModel):
    session_id: str


@app.get("/health")
def health() -> dict:
    return {"ok": True, "analyzer_version": ANALYZER_VERSION}


@app.post("/reminders/send", dependencies=[Depends(require_token)])
def send_reminders(
    store: Annotated[Store, Depends(get_store)],
    sender: Annotated[reminders.Sender, Depends(get_push_sender)],
) -> dict:
    """Called by the database every few minutes when someone is due (supabase/migrations)."""
    key = os.environ.get("VAPID_PRIVATE_KEY", "")
    if not key:  # before claiming, so a missing key doesn't use up today's reminders
        raise HTTPException(status_code=503, detail="Reminders aren't set up yet.")
    try:
        return reminders.send_due(store, sender, key)
    except StoreError as e:
        log.error("reminders: %s", e)
        raise HTTPException(status_code=502, detail="Couldn't read the reminders.")


@app.post("/analyze", dependencies=[Depends(require_token)])
def analyze(
    req: AnalyzeRequest,
    store: Annotated[Store, Depends(get_store)],
    analyzer: Annotated[Analyzer, Depends(get_analyzer)],
    measurer: Annotated[Analyzer, Depends(get_emotion_measurer)],
    judge: Annotated[range_score.Judge, Depends(get_emotion_judge)],
) -> dict:
    try:
        rid = str(uuid.UUID(req.recording_id))
    except ValueError:
        raise HTTPException(status_code=422, detail="recording_id must be a uuid")

    rec = _load(store, rid)
    if rec["status"] == "done":
        return {**_result(rid, rec["duration_s"]), **_saved(store, rec)}
    # "processing" is not refused: if the service died mid-run the row would be stuck there.
    # So two runs can overlap (Retry after Cancel or a timeout). The first to finish marks the
    # row done; the other never moves it off done (unless_done) and returns the saved result.

    path = rec.get("tmp_audio_path")
    if not path:
        raise HTTPException(
            status_code=410, detail="The uploaded copy is gone. Send the take again."
        )
    # The row is the user's own, but its path is a column they can write: only ever touch files
    # in that user's own folder.
    if not path.startswith(f"tmp/{rec['user_id']}/") or ".." in path:
        _fail(store, rid, "bad audio path")
        raise HTTPException(status_code=422, detail="This take's upload is in the wrong place.")
    exercise = _exercise(store, rec)  # None unless kind = 'exercise'
    emotion = _emotion(store, rec)  # None unless kind = 'emotion'

    if not _update(store, rid, {"status": "processing", "error": None}, unless_done=True):
        return _done(store, rid)
    t0 = time.perf_counter()
    try:
        data = store.download(path)
    except StoreError as e:
        # Keep the file: the download may work on a retry.
        log.error("download %s: %s", rid, e)
        if not _fail(store, rid, "couldn't download the audio"):
            return _done(store, rid)
        raise HTTPException(status_code=502, detail="Couldn't fetch your take. Try again.")

    t_download = time.perf_counter()
    try:
        if emotion is not None:
            kwargs = {"sentences": emotion["sentences"], "syllables": emotion["syllables"]}
            duration, analysis = _process(data, Path(path).suffix, measurer, kwargs)
        else:
            if exercise is not None:
                kwargs = {"exercise": exercise["check_type"]}
            else:
                kwargs = {"context": _context(store, rec)}
            duration, analysis = _process(data, Path(path).suffix, analyzer, kwargs)
    except AudioError as e:
        if not _fail(store, rid, str(e)):
            return _done(store, rid)
        _delete(store, rid, path)  # a file we can't read won't read on a retry either
        raise HTTPException(status_code=422, detail="Couldn't read this recording.")
    except TranscribeError as e:
        # Keep the file: Groq may be back (or have quota again) on a retry.
        log.error("transcribe %s: %s", rid, e)
        if not _fail(store, rid, f"transcript: {e}"):
            return _done(store, rid)
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        # A bug in a metric. Say so on the row (never leave it in "processing") and keep the
        # file so Retry works once it's fixed.
        log.exception("analysis %s", rid)
        if not _fail(store, rid, f"analysis: {type(e).__name__}: {e}"[:500]):
            return _done(store, rid)
        raise HTTPException(
            status_code=500, detail="Something went wrong while scoring. Try again."
        )

    t_analysis = time.perf_counter()
    if emotion is not None:
        timings = {"download": t_download - t0, "measure": t_analysis - t_download}
        return _finish_emotion(store, rec, emotion, duration, analysis, judge, timings, t0)
    try:
        story = _own_story(store, exercise, rid, analysis)
    except (StoreError, moments.PickError) as e:
        # Before anything is saved, and the file stays: a retry can check the same take.
        log.error("story %s: %s", rid, e)
        if not _fail(store, rid, f"story: {e}"[:500]):
            return _done(store, rid)
        detail = str(e) if isinstance(e, moments.PickError) else "Couldn't check it. Try again."
        raise HTTPException(status_code=503, detail=detail)
    analysis_row, score_rows = to_rows(rid, rec["user_id"], analysis)
    if exercise is not None:
        score_rows = []  # an exercise take would skew the scorecard and progress (#40)
    try:
        store.save_results(analysis_row, score_rows)
        session = _save_exercise(store, rec, exercise, analysis, story) if exercise else None
    except StoreError as e:
        # Keep the file: saving may work on a retry, and the take isn't done until it's saved.
        log.error("save %s: %s", rid, e)
        if not _fail(store, rid, "couldn't save the result"):
            return _done(store, rid)
        raise HTTPException(status_code=502, detail="Couldn't save the result. Try again.")

    _update(store, rid, {"status": "done", "duration_s": round(duration, 2), "error": None})
    t_saved = time.perf_counter()
    _delete(store, rid, path)
    # After the delete, so nothing about the focus week can keep the user's audio in Storage.
    focus = _focus(store, rec, analysis.get("weakest"), analysis.get("metrics") or {})
    # One line per take in Vercel's runtime logs (#24): where the time went, cold start aside.
    stages = {
        "download": t_download - t0,
        "convert_and_analyse": t_analysis - t_download,
        "save": t_saved - t_analysis,
        "total": t_saved - t0,
    }
    print(json.dumps({"timings_s": {k: round(v, 2) for k, v in stages.items()},
                      "pipeline_s": analysis.get("timings_s"), "recording_id": rid,
                      "audio_s": round(duration, 1)}), flush=True)  # fmt: skip
    return {
        **_result(rid, round(duration, 2)),
        "analysis": analysis_row,
        "scores": score_rows,
        "focus_week": focus,  # set only when this take saved a focus (#41, #116)
        **({"exercise": _reply(session)} if session else {}),
    }


def _emotion(store: Store, rec: dict) -> dict | None:
    """An Emotion range take's session, checked: the user's own, still open, and the take's
    emotion one of the session's. With the sentences' count and syllables, for the rate."""
    if rec.get("kind") != "emotion":
        return None
    sid, label = rec.get("emotion_session_id"), rec.get("emotion")
    try:
        session = store.get_emotion_session(sid) if sid else None
        sentences = store.get_emotion_sentences(session["sentence_ids"]) if session else []
    except StoreError as e:
        log.error("emotion session %s: %s", rec["id"], e)
        raise HTTPException(status_code=502, detail="Couldn't reach the database. Try again.")
    if session is None or session["user_id"] != rec["user_id"]:
        _fail(store, rec["id"], "emotion take without a known session")
        raise HTTPException(status_code=422, detail="This take isn't linked to a session.")
    if label not in ["neutral", *session["emotions"]]:
        _fail(store, rec["id"], f"emotion {label!r} isn't in this session")
        raise HTTPException(status_code=422, detail="This take's emotion isn't in its session.")
    if session["status"] == "done":
        _fail(store, rec["id"], "session already scored")
        raise HTTPException(status_code=409, detail="This session is already scored.")
    known = {s["id"]: s for s in sentences}
    syllables = sum(known[i]["syllables"] for i in session["sentence_ids"] if i in known)
    return {
        "session": session,
        "label": label,
        "sentences": len(session["sentence_ids"]),
        # Only when every sentence is known: a partial count would make the rate look slow.
        "syllables": syllables if len(known) == len(session["sentence_ids"]) else None,
    }


def _finish_emotion(
    store: Store,
    rec: dict,
    emotion: dict,
    duration: float,
    measured: dict,
    judge: range_score.Judge,
    timings: dict,
    t0: float,
) -> dict:
    """Save the take's features, mark it done, delete the audio, then score the session if this
    was its last take. Scoring never fails the take: the session says what happened."""
    rid, path = rec["id"], rec["tmp_audio_path"]
    features = measured["features"]
    if (features.get("speech_s") or 0) < MIN_EMOTION_SPEECH_S:
        if not _fail(store, rid, "too little speech"):
            return _done(store, rid)
        _delete(store, rid, path)  # silence won't have more speech on a retry
        raise HTTPException(
            status_code=422, detail="We couldn't hear you in this take. Record it again."
        )
    try:
        store.save_emotion_take({
            "recording_id": rid, "session_id": emotion["session"]["id"],
            "user_id": rec["user_id"], "emotion": emotion["label"],
            "features": features, "ml": measured.get("ml"),
        })  # fmt: skip
    except StoreError as e:
        log.error("save emotion take %s: %s", rid, e)
        if not _fail(store, rid, "couldn't save the take"):
            return _done(store, rid)
        raise HTTPException(status_code=502, detail="Couldn't save the take. Try again.")
    _update(store, rid, {"status": "done", "duration_s": round(duration, 2), "error": None})
    t_saved = time.perf_counter()
    _delete(store, rid, path)
    session = _score_session(store, emotion["session"]["id"], judge)
    timings = {**timings, "save": t_saved - t0 - sum(timings.values()),
               "score": time.perf_counter() - t_saved, "total": time.perf_counter() - t0}  # fmt: skip
    print(json.dumps({"timings_s": {k: round(v, 2) for k, v in timings.items()},
                      "recording_id": rid, "kind": "emotion",
                      "audio_s": round(duration, 1)}), flush=True)  # fmt: skip
    return {
        **_result(rid, round(duration, 2)),
        "emotion": {"take": emotion["label"], "features": features, "session": session},
    }


def _score_session(store: Store, session_id: str, judge: range_score.Judge) -> dict | None:
    try:
        return range_score.score_session(store, session_id, judge)
    except StoreError as e:
        log.error("emotion session %s: %s", session_id, e)
        return None


@app.post("/emotion/score", dependencies=[Depends(require_token)])
def emotion_score(
    req: EmotionScoreRequest,
    store: Annotated[Store, Depends(get_store)],
    judge: Annotated[range_score.Judge, Depends(get_emotion_judge)],
) -> dict:
    """Score a session (or return its saved score). For Retry after the judge failed, or when
    the last take's run ended before scoring. Safe to call any number of times."""
    try:
        sid = str(uuid.UUID(req.session_id))
    except ValueError:
        raise HTTPException(status_code=422, detail="session_id must be a uuid")
    try:
        session = range_score.score_session(store, sid, judge)
    except StoreError as e:
        log.error("emotion session %s: %s", sid, e)
        raise HTTPException(status_code=502, detail="Couldn't reach the database. Try again.")
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found.")
    return session


def _exercise(store: Store, rec: dict) -> dict | None:
    """The exercise an exercise take was for. A take that names none can't be checked."""
    if rec.get("kind") != "exercise":
        return None
    try:
        ex = store.get_exercise(rec["exercise_id"]) if rec.get("exercise_id") else None
    except StoreError as e:
        log.error("exercise %s: %s", rec["id"], e)
        raise HTTPException(status_code=502, detail="Couldn't reach the database. Try again.")
    if ex is None:
        _fail(store, rec["id"], "exercise take without a known exercise")
        raise HTTPException(status_code=422, detail="This take isn't linked to an exercise.")
    # The app offers one exercise per metric (#58) and the Green Room a few more it can check
    # (#81); the rest stay in the library. An old link to one of those can't start a take. A take
    # already done still comes back (checked earlier).
    if not (ex.get("in_app") or ex.get("green_room")):
        _fail(store, rec["id"], "exercise not in the app")
        raise HTTPException(
            status_code=422,
            detail="This exercise isn't in the app. Pick one from Stage or the Green Room.",
        )
    return ex


def _own_story(store: Store, exercise: dict | None, rid: str, analysis: dict) -> dict | None:
    """Rush and Land told in the speaker's own words (#143): the check, or None for any other take.
    Raises PickError when the AI can't answer, and StoreError."""
    if exercise is None or exercise["check_type"] != "rush_and_land":
        return None
    if not moments.is_own(store.get_marks(rid)):
        return None
    words = (analysis.get("transcript") or {}).get("words") or []
    try:
        return moments.check_story(exercise["check_params"], words, analysis["duration_s"])
    except moments.PickError:
        raise
    except Exception:  # a bug here shouldn't fail the take, as in _save_exercise
        log.exception("story check %s", rid)
        return {"passed": None, "result": {"summary": "Couldn't check this one. Try it again."}}


def _save_exercise(
    store: Store, rec: dict, exercise: dict, analysis: dict, outcome: dict | None = None
) -> dict:
    """Check the take against the exercise's goal, unless `outcome` says how it went already, and
    save the day's session (raises StoreError)."""
    if outcome is not None:
        return _save_session(store, rec, exercise, outcome)
    measures = (analysis.get("exercise") or {}).get("measures") or {}
    baseline = _baseline(store, rec, exercise)
    marks = store.get_marks(rec["id"]) if exercise["check_type"] in NEEDS_CARDS else None
    try:
        if exercise["check_type"] in NEEDS_CARDS:
            count, duration = len(exercise["check_params"]["cards"]), analysis["duration_s"]
            words = (analysis.get("transcript") or {}).get("words") or []
            cards = read_cards(words, marks, count, duration)
            measures = {**measures, **cards, "duration_s": duration}
        outcome = check(exercise, measures, baseline)
    except Exception:
        # A bug in a check (say, a check_params key missing from a new seed) shouldn't fail the
        # take or keep the audio: save it as not checked, which the app shows as "try again".
        log.exception("exercise check %s", rec["id"])
        outcome = {"passed": None, "result": {"summary": "Couldn't check this one. Try it again."}}
    return _save_session(store, rec, exercise, outcome)


def _save_session(store: Store, rec: dict, exercise: dict, outcome: dict) -> dict:
    return store.save_exercise_session(
        {
            "user_id": rec["user_id"],
            "exercise_id": exercise["id"],
            "recording_id": rec["id"],
            "local_date": local_today(store.get_timezone(rec["user_id"])).isoformat(),
            **outcome,
        }
    )


def _baseline(store: Store, rec: dict, exercise: dict) -> dict | None:
    """P1 compares with the focus week's baseline take: {"fillers_per_min": its rate}. R5 with the
    speaker's usual pace: {"wpm": words a minute}."""
    if exercise["check_type"] in NEEDS_USUAL_PACE:
        usual = store.get_usual_pace(rec["user_id"])
        return {"wpm": usual} if usual else None
    metric = NEEDS_BASELINE.get(exercise["check_type"])
    if not metric:
        return None
    today = local_today(store.get_timezone(rec["user_id"]))
    week = store.latest_focus_week(rec["user_id"], on=today)
    base_id = (week or {}).get("baseline_recording_id")
    score = store.get_score(base_id, metric) if base_id else None
    value = (score or {}).get("value")
    return {"fillers_per_min": float(value)} if value is not None else None


def _reply(session: dict) -> dict:
    return {"passed": session.get("passed"), "result": session.get("result")}


def _focus(store: Store, rec: dict, weakest: str | None, metrics: dict[str, dict]) -> dict | None:
    """The focus this take saves, from today (#83, #116): a Performance keeps the focus or moves
    it on (#144), and the first scored take picks one. Returns the row it saved, else None. Never
    fails the take: the scores are saved, the audio is deleted, and the next scored take tries
    again. So anything that goes wrong here (the database, the network, a bug) is logged."""
    if rec.get("kind") not in SCORED_KINDS or not weakest:
        return None
    try:
        today = local_today(store.get_timezone(rec["user_id"]))
    except Exception:
        log.exception("focus week %s: the user's day", rec["id"])
        return None
    try:
        if rec["kind"] in SET_KINDS:
            history = store.focus_history(rec["user_id"], on=today)
            return store.set_focus_week(from_set(rec, weakest, metrics, history, today))
        row = first_focus(rec, weakest, store.latest_focus_week(rec["user_id"], on=today), today)
        return store.start_focus_week(row) if row else None
    except StoreError as e:
        log.error("focus week %s: %s", rec["id"], e)
    except Exception:
        log.exception("focus week %s", rec["id"])
    return None


def _context(store: Store, rec: dict) -> dict:
    """The prompt and 5 words for Tonality. Missing context only makes the judge less informed."""
    try:
        return store.get_context(rec["user_id"], rec.get("prompt_id"))
    except StoreError as e:
        log.warning("context %s: %s", rec["id"], e)
        return {}


def _process(data: bytes, suffix: str, analyzer: Analyzer, kwargs: dict) -> tuple[float, dict]:
    with tempfile.TemporaryDirectory() as d:
        src = Path(d) / f"in{suffix or '.bin'}"
        dst = Path(d) / "audio.wav"
        src.write_bytes(data)
        to_wav(src, dst)
        duration = wav_duration(dst)
        if duration < MIN_AUDIO_SECONDS:
            raise AudioError("the recording is empty")
        return duration, analyzer(dst, **kwargs)


def _result(rid: str, duration) -> dict:
    return {
        "recording_id": rid,
        "status": "done",
        "duration_s": float(duration) if duration is not None else None,
        "analyzer_version": ANALYZER_VERSION,
    }


def _done(store: Store, rid: str) -> dict:
    """Another run finished this take first: answer with what it saved."""
    rec = _load(store, rid)
    return {**_result(rid, rec["duration_s"]), **_saved(store, rec)}


def _saved(store: Store, rec: dict) -> dict:
    """A take that's already done: the saved rows, same shape as a fresh run returns."""
    rid = rec["id"]
    try:
        saved = store.get_results(rid)
        if rec.get("kind") == "exercise":
            session = store.get_exercise_session(rid)
            if session:
                saved["exercise"] = _reply(session)
        if rec.get("kind") == "emotion" and rec.get("emotion_session_id"):
            session = store.get_emotion_session(rec["emotion_session_id"])
            saved["emotion"] = {
                "take": rec.get("emotion"),
                "session": range_score.state(session) if session else None,
            }
        return saved
    except StoreError as e:
        log.error("read results %s: %s", rid, e)
        raise HTTPException(status_code=502, detail="Couldn't reach the database. Try again.")


def _load(store: Store, rid: str) -> dict:
    try:
        rec = store.get_recording(rid)
    except StoreError as e:
        log.error("load %s: %s", rid, e)
        raise HTTPException(status_code=502, detail="Couldn't reach the database. Try again.")
    if rec is None:
        raise HTTPException(status_code=404, detail="Recording not found.")
    return rec


def _update(store: Store, rid: str, fields: dict, unless_done: bool = False) -> bool:
    try:
        return store.update_recording(rid, fields, unless_done=unless_done)
    except StoreError as e:
        log.error("update %s: %s", rid, e)
        raise HTTPException(status_code=502, detail="Couldn't save the result. Try again.")


def _fail(store: Store, rid: str, error: str) -> bool:
    """Mark the row failed, unless another run already finished it. False means it's done."""
    try:
        return store.update_recording(
            rid, {"status": "failed", "error": error[:500]}, unless_done=True
        )
    except StoreError as e:
        log.error("mark failed %s: %s", rid, e)
        return True


def _delete(store: Store, rid: str, path: str) -> None:
    """Delete the temporary copy and clear its path. A failed delete is logged, not fatal."""
    try:
        store.delete(path)
        store.update_recording(rid, {"tmp_audio_path": None})
    except StoreError as e:
        log.error("delete %s: %s", rid, e)
