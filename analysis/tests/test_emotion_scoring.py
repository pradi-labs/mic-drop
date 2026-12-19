"""Emotion range scoring (#70): the judge, the blend, session scoring, and the service routes.

The judge answers from tests/fixtures/groq_emotion.json, a real response shape. Session scoring
runs on a fake Supabase that behaves like the real tables (upserts, the claim's conditions)."""

import json
import wave
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import numpy as np
import pytest
from fastapi.testclient import TestClient
from test_analyze import USER, FakeStore, clip, needs_ffmpeg

from app import range_score
from app.main import app, get_emotion_judge, get_emotion_measurer, get_store
from app.metrics import emotion_judge as ej
from app.metrics import emotion_ml
from app.metrics.emotion import DELTA_KEYS, SCALES
from app.store import StoreError

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "groq_emotion.json").read_text())
SEED = Path(__file__).resolve().parents[2] / "supabase" / "seed"
EMOTIONS = {e["id"]: e for e in json.loads((SEED / "emotions.json").read_text())}
SID = "5e55a0aa-1111-4222-8333-944455556666"
HEADERS = {"Authorization": "Bearer secret"}
NOW = datetime(2026, 12, 17, 10, 0, tzinfo=UTC)

NEUTRAL = {"pitch_median_hz": 130.0, "pitch_sd_st": 1.5, "pitch_range_st": 4.0,
           "end_contour_st": -0.5, "energy_db": -24.0, "dynamic_range_db": 10.0,
           "rate_sps": 4.0, "pause_s": 1.0, "pause_count": 2, "hnr_db": 12.0,
           "spectral_tilt_db": -14.0, "speech_s": 9.0}  # fmt: skip


def moved(**change) -> dict:
    """Neutral features with some changed: pitch in semitones, the rest in their own units."""
    f = dict(NEUTRAL)
    if "pitch" in change:
        f["pitch_median_hz"] = NEUTRAL["pitch_median_hz"] * 2 ** (change.pop("pitch") / 12)
    for k, v in change.items():
        f[k] = NEUTRAL[k] + v
    return f


ANGRY = moved(pitch=2, energy_db=6, end_contour_st=-2, spectral_tilt_db=5, rate_sps=0.4)
SAD = moved(pitch=-2, energy_db=-4, rate_sps=-0.8, pause_s=0.4, spectral_tilt_db=-3)
CURIOUS = moved(pitch=1.5, end_contour_st=3.5, pitch_range_st=2)


# ---------- The judge ----------


def groq(*answers):
    """A Groq stand-in: each call gets the next answer (a status code or a content dict)."""
    seen = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(json.loads(request.content))
        a = answers[min(len(seen) - 1, len(answers) - 1)]
        if isinstance(a, int):
            return httpx.Response(a, json={"error": "nope"})
        body = json.loads(json.dumps(FIXTURE))
        body["choices"][0]["message"]["content"] = json.dumps(a)
        return httpx.Response(200, json=body)

    return httpx.Client(transport=httpx.MockTransport(handle)), seen


def fixture_answer() -> dict:
    return json.loads(FIXTURE["choices"][0]["message"]["content"])


def takes_for_judge(**features) -> list[dict]:
    from app.metrics import emotion as em

    out = []
    for eid, f in features.items():
        d = em.deltas(NEUTRAL, f)
        p = EMOTIONS[eid]["reference_profile"]
        out.append({"id": eid, "label": EMOTIONS[eid]["label"], "cue": EMOTIONS[eid]["cue"],
                    "profile": p, "deltas": d, "match": em.profile_match(d, p)})  # fmt: skip
    return out


TAKES = {"angry": ANGRY, "sad": SAD, "curious": CURIOUS}


def test_judge_reads_the_fixture_and_cleans_dashes():
    http, seen = groq(fixture_answer())
    r = ej.judge(NEUTRAL, takes_for_judge(**TAKES), {"score": 7, "closest": {"a": "angry", "b": "curious"}},
                 api_key="k", client=http)  # fmt: skip
    assert r["model"] == "openai/gpt-oss-120b"
    assert {k: v["score"] for k, v in r["emotions"].items()} == {"angry": 7, "sad": 5, "curious": 8}
    assert "—" not in r["emotions"]["sad"]["reason"]
    assert (
        r["emotions"]["sad"]["reason"]
        == "You slowed down by 18%, but your pitch stayed where it was."
    )
    # The prompt carries the measured changes, the expected directions and the closest pair.
    user = seen[0]["messages"][1]["content"]
    assert "loudness: +6.0 dB; usually goes up (KEY)" in user
    assert "The two most alike: angry and curious." in user
    schema = seen[0]["response_format"]["json_schema"]["schema"]
    assert schema["properties"]["emotions"]["items"]["properties"]["id"]["enum"] == list(TAKES)


def test_an_unusable_answer_goes_to_the_next_model():
    bad = fixture_answer()
    bad["emotions"][0]["reason"] = "That sounded angry."  # no number
    http, seen = groq(bad, fixture_answer())
    r = ej.judge(NEUTRAL, takes_for_judge(**TAKES), {"score": None}, api_key="k", client=http)
    assert r["model"] == ej.MODELS[1] and len(seen) == 2


@pytest.mark.parametrize(
    "broken",
    [
        lambda a: a["emotions"].pop(),  # an emotion missing
        lambda a: a["emotions"].append(dict(a["emotions"][0])),  # one twice
        lambda a: a["emotions"][0].update(score=11),
        lambda a: a["emotions"][0].update(score=True),
        lambda a: a["emotions"][0].update(id="happy"),
        lambda a: a["emotions"][0].update(**{"try": " "}),
    ],
)
def test_clean_refuses_broken_answers(broken):
    a = fixture_answer()
    broken(a)
    with pytest.raises(ej.JudgeError):
        ej.clean(a, takes_for_judge(**TAKES))


def test_a_take_that_barely_moved_scores_two_at_most():
    still = moved(energy_db=0.3, rate_sps=0.05)
    out = ej.clean(fixture_answer(), takes_for_judge(angry=still, sad=SAD, curious=CURIOUS))
    assert out["angry"] == {**out["angry"], "score": 2, "capped_from": 7}
    assert out["curious"]["score"] == 8


def test_out_of_quota_on_both_models_is_back_tomorrow():
    http, _ = groq(429)
    r = ej.judge(NEUTRAL, takes_for_judge(**TAKES), {"score": None}, api_key="k", client=http)
    assert r == {"emotions": None, "status": "back tomorrow"}
    http, _ = groq(500)
    r = ej.judge(NEUTRAL, takes_for_judge(**TAKES), {"score": None}, api_key="k", client=http)
    assert r["status"] == "couldn't judge this time"


def test_no_key_means_not_switched_on():
    assert ej.judge(NEUTRAL, [], {})["status"] == "not switched on"


def test_ml_is_off_and_never_counts():
    assert emotion_ml.classify(Path("x.wav")) is None
    assert emotion_ml.label_score(None, "angry") is None
    assert emotion_ml.label_score({"labels": {"angry": 0.8}}, "angry") == 8
    assert emotion_ml.label_score({"labels": {"angry": 0.8}}, None) is None


# ---------- Blend and Range score ----------


def test_blend():
    w = range_score.BLEND
    assert range_score.blend(8, 0.5, None) == round(
        (w["llm"] * 8 + w["measured"] * 5) / (w["llm"] + w["measured"])
    )
    assert range_score.blend(8, None, None) == 8  # nothing measured: the judge alone
    assert range_score.blend(None, 0.9, 9) is None  # no judge, no score
    assert range_score.blend(8, 0.5, 2) == range_score.blend(8, 0.5, None)  # ML has no weight yet
    assert range_score.blend(10, 1.0, None) == 10 and range_score.blend(0, 0.0, None) == 0


def test_range_score():
    assert range_score.range_score([7, 5, 8], 10) == round(0.7 * (20 / 3) + 0.3 * 10)
    assert range_score.range_score([7, 5, 8], None) == 7
    assert range_score.range_score([0, 0, 0], 0) == 0


def test_latest_take_per_emotion_wins():
    takes = [{"emotion": "sad", "created_at": "2026-12-17T10:00:02Z", "recording_id": "new"},
             {"emotion": "sad", "created_at": "2026-12-17T10:00:01Z", "recording_id": "old"}]  # fmt: skip
    assert range_score.latest_takes(takes)["sad"]["recording_id"] == "new"


def test_a_redo_wins_even_if_the_old_take_was_measured_later():
    # The first take was slow: its row was saved after the redo's, but it was recorded first.
    takes = [{"emotion": "sad", "created_at": "2026-12-17T10:00:09Z", "recorded_at": "2026-12-17T09:59:00Z", "recording_id": "old"},
             {"emotion": "sad", "created_at": "2026-12-17T10:00:05Z", "recorded_at": "2026-12-17T09:59:40Z", "recording_id": "redo"}]  # fmt: skip
    assert range_score.latest_takes(takes)["sad"]["recording_id"] == "redo"


# ---------- Session scoring on a fake Supabase ----------


class EmotionStore(FakeStore):
    def __init__(
        self, row=None, files=None, status="recording", emotions=("angry", "sad", "curious")
    ):
        super().__init__(row, files or {})
        self.session = {"id": SID, "user_id": USER, "sentence_ids": ["s01", "s02", "s03"],
                        "emotions": list(emotions), "local_date": "2026-12-17", "status": status,
                        "range_score": None, "distinctness": None, "result": None, "error": None,
                        "scoring_started_at": None}  # fmt: skip
        self.takes: dict[str, dict] = {}
        self.exercises["T5-emotion-range"] = {"id": "T5-emotion-range", "metric": "tonality",
                                              "check_type": "emotion_range",
                                              "check_params": {"pass_range": 6}}  # fmt: skip
        self.clock = 0

    def add_take(self, emotion, features, rid=None):
        self.clock += 1
        rid = rid or f"rec-{emotion}"
        self.takes[rid] = {"recording_id": rid, "session_id": SID, "user_id": USER,
                           "emotion": emotion, "features": features, "ml": None,
                           "created_at": f"2026-12-17T10:00:{self.clock:02d}Z"}  # fmt: skip

    def get_emotion_session(self, session_id):
        return dict(self.session) if session_id == SID else None

    def get_emotion_takes(self, session_id):
        return [dict(t) for t in self.takes.values() if t["session_id"] == session_id]

    def get_emotions(self, ids):
        return [EMOTIONS[i] for i in ids]

    def get_emotion_sentences(self, ids):
        sents = {s["id"]: s for s in json.loads((SEED / "emotion_sentences.json").read_text())}
        return [{**sents[i], "syllables": 12} for i in ids if i in sents]

    def claim_emotion_session(self, session_id, now, stale_before):
        s = self.session
        free = s["status"] in ("recording", "failed") or (
            s["status"] == "scoring" and (s["scoring_started_at"] or "") < stale_before
        )
        if free:
            s.update(status="scoring", scoring_started_at=now, error=None)
        return free

    def update_emotion_session(self, session_id, fields):
        self.session.update(fields)

    def save_emotion_take(self, row):
        self.clock += 1
        self.takes[row["recording_id"]] = {
            **row,
            "created_at": f"2026-12-17T10:00:{self.clock:02d}Z",
        }

    def update_emotion_take(self, recording_id, fields):
        self.takes[recording_id].update(fields)


def full_store(**kw) -> EmotionStore:
    s = EmotionStore(**kw)
    for e, f in [("neutral", NEUTRAL), ("angry", ANGRY), ("sad", SAD), ("curious", CURIOUS)]:
        s.add_take(e, f)
    return s


class Judge:
    """Answers like the fixture; counts its calls."""

    def __init__(self, answer=None):
        self.calls = 0
        self.answer = answer

    def __call__(self, neutral, takes, spread):
        self.calls += 1
        if self.answer is not None:
            return self.answer
        return {"emotions": ej.clean(fixture_answer(), takes), "model": "test"}


def test_a_session_with_takes_missing_waits():
    s = EmotionStore()
    s.add_take("neutral", NEUTRAL)
    s.add_take("angry", ANGRY)
    judge = Judge()
    r = range_score.score_session(s, SID, judge, NOW)
    assert r["status"] == "recording" and r["missing"] == ["sad", "curious"]
    assert judge.calls == 0 and s.session["status"] == "recording"


def test_a_full_session_is_scored_once():
    s, judge = full_store(), Judge()
    r = range_score.score_session(s, SID, judge, NOW)
    assert r["status"] == "done"
    res = r["result"]
    assert [e["id"] for e in res["emotions"]] == ["angry", "sad", "curious"]
    for e in res["emotions"]:
        assert 0 <= e["score"] <= 10
        assert e["score"] == range_score.blend(e["llm"], e["measured"] / 10, None)
        assert set(e["deltas"]) == set(DELTA_KEYS)
    assert r["range_score"] == range_score.range_score([e["score"] for e in res["emotions"]],
                                                       r["distinctness"])  # fmt: skip
    assert s.session["analyzer_version"] and s.session["scoring_started_at"]
    # Each take keeps its score; the day's exercise row counts for the streak.
    assert s.takes["rec-angry"]["score"] == res["emotions"][0]["score"]
    assert s.takes["rec-neutral"].get("score") is None
    ex = s.sessions["rec-neutral"]
    assert ex["exercise_id"] == "T5-emotion-range" and ex["local_date"] == "2026-12-17"
    assert ex["passed"] == (r["range_score"] >= 6)
    # Again: the saved score, no second judge call.
    assert range_score.score_session(s, SID, judge, NOW) == r
    assert judge.calls == 1


def test_judge_out_of_quota_fails_the_session_and_retry_scores_it():
    s = full_store()
    r = range_score.score_session(s, SID, Judge({"emotions": None, "status": "back tomorrow"}), NOW)
    assert r["status"] == "failed" and r["error"] == "back tomorrow"
    assert s.session["scoring_started_at"] is None and s.sessions == {}
    r = range_score.score_session(s, SID, Judge(), NOW)
    assert r["status"] == "done" and r["error"] is None


def test_a_live_claim_is_left_alone_and_a_stale_one_is_taken_over():
    s = full_store()
    s.session.update(
        status="scoring",
        scoring_started_at=(NOW - timedelta(seconds=30)).strftime("%Y-%m-%dT%H:%M:%SZ"),
    )
    judge = Judge()
    assert range_score.score_session(s, SID, judge, NOW)["status"] == "scoring"
    assert judge.calls == 0
    s.session["scoring_started_at"] = (NOW - timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M:%SZ")
    assert range_score.score_session(s, SID, judge, NOW)["status"] == "done"


def test_a_redo_replaces_the_take_before_it():
    s = full_store()
    s.add_take("sad", moved(pitch=-4, energy_db=-8, rate_sps=-1.2, pause_s=0.8), rid="rec-sad-2")
    range_score.score_session(s, SID, Judge(), NOW)
    assert "score" in s.takes["rec-sad-2"] and "score" not in s.takes["rec-sad"]


def test_a_save_that_fails_mid_scoring_never_leaves_it_claimed():
    s = full_store()

    def broken(*a, **kw):
        raise StoreError("boom")

    s.save_exercise_session = broken
    r = range_score.score_session(s, SID, Judge(), NOW)
    assert r["status"] == "failed" and s.session["status"] == "failed"
    assert s.session["scoring_started_at"] is None


def test_no_t5_exercise_still_scores():
    s = full_store()
    del s.exercises["T5-emotion-range"]
    assert range_score.score_session(s, SID, Judge(), NOW)["status"] == "done"
    assert s.sessions == {}


# ---------- The service routes ----------


@pytest.fixture
def call(monkeypatch):
    monkeypatch.setenv("ANALYSIS_TOKEN", "secret")
    client = TestClient(app)

    def _call(store, path, body, measurer=None, judge=None):
        app.dependency_overrides[get_store] = lambda: store
        app.dependency_overrides[get_emotion_judge] = lambda: judge or Judge()
        if measurer:
            app.dependency_overrides[get_emotion_measurer] = lambda: measurer
        try:
            return client.post(path, json=body, headers=HEADERS)
        finally:
            app.dependency_overrides.clear()

    return _call


TAKE_ID = "0b6a3c1e-8d2f-4c55-9a51-2f6e7c1d9b11"
TAKE_PATH = f"tmp/{USER}/{TAKE_ID}.m4a"


def take_row(**kw):
    return {"id": TAKE_ID, "user_id": USER, "kind": "emotion", "tmp_audio_path": TAKE_PATH,
            "status": "uploaded", "duration_s": None, "emotion_session_id": SID,
            "emotion": "curious", **kw}  # fmt: skip


def measuring(features):
    seen = {}

    def measure(wav, sentences, syllables):
        seen.update(sentences=sentences, syllables=syllables)
        return {"features": features, "ml": None}

    return measure, seen


@needs_ffmpeg
def test_the_last_take_is_saved_deleted_and_scores_the_session(call, tmp_path):
    s = EmotionStore(take_row(), {TAKE_PATH: clip(tmp_path, 3.0)})
    for e, f in [("neutral", NEUTRAL), ("angry", ANGRY), ("sad", SAD)]:
        s.add_take(e, f)
    measure, seen = measuring(CURIOUS)
    r = call(s, "/analyze", {"recording_id": TAKE_ID}, measurer=measure)
    assert r.status_code == 200, r.text
    assert seen == {"sentences": 3, "syllables": 36}
    assert s.takes[TAKE_ID]["emotion"] == "curious"
    assert s.row["status"] == "done" and TAKE_PATH not in s.files
    assert s.analyses == {} and s.scores == {} and s.weeks == []  # never the scorecard
    assert r.json()["emotion"]["session"]["status"] == "done"
    # Asking again (a retry after a timeout) returns the take's saved state.
    again = call(s, "/analyze", {"recording_id": TAKE_ID}, measurer=measure)
    assert again.json()["emotion"]["session"]["range_score"] == s.session["range_score"]


@needs_ffmpeg
def test_an_early_take_leaves_the_session_recording(call, tmp_path):
    s = EmotionStore(take_row(emotion="neutral"), {TAKE_PATH: clip(tmp_path, 3.0)})
    r = call(s, "/analyze", {"recording_id": TAKE_ID}, measurer=measuring(NEUTRAL)[0])
    assert r.status_code == 200, r.text
    assert r.json()["emotion"]["session"]["missing"] == ["angry", "sad", "curious"]


@needs_ffmpeg
def test_a_silent_take_fails_and_is_deleted(call, tmp_path):
    s = EmotionStore(take_row(), {TAKE_PATH: clip(tmp_path, 3.0)})
    r = call(s, "/analyze", {"recording_id": TAKE_ID}, measurer=measuring({"speech_s": 0.0})[0])
    assert r.status_code == 422
    assert s.row["status"] == "failed" and TAKE_PATH not in s.files and s.takes == {}


@pytest.mark.parametrize(
    "change, status",
    [
        ({"emotion": "happy"}, 422),  # not one of the session's emotions
        ({"emotion_session_id": None}, 422),
        ({"emotion_session_id": "5e55a0aa-0000-4222-8333-944455556666"}, 422),  # unknown
    ],
)
def test_takes_that_dont_fit_their_session_are_refused(call, change, status):
    s = EmotionStore(take_row(**change), {TAKE_PATH: b"x"})
    r = call(s, "/analyze", {"recording_id": TAKE_ID})
    assert r.status_code == status and s.row["status"] == "failed"


def test_a_take_for_another_users_session_is_refused(call):
    s = EmotionStore(take_row(), {TAKE_PATH: b"x"})
    s.session["user_id"] = "someone-else"
    assert call(s, "/analyze", {"recording_id": TAKE_ID}).status_code == 422


def test_a_take_for_a_scored_session_is_refused(call):
    s = EmotionStore(take_row(), {TAKE_PATH: b"x"}, status="done")
    assert call(s, "/analyze", {"recording_id": TAKE_ID}).status_code == 409


def test_score_route(call):
    s = full_store()
    assert call(s, "/emotion/score", {"session_id": "nope"}).status_code == 422
    other = "5e55a0aa-0000-4222-8333-944455556666"
    assert call(s, "/emotion/score", {"session_id": other}).status_code == 404
    r = call(s, "/emotion/score", {"session_id": SID})
    assert r.status_code == 200 and r.json()["status"] == "done"


def test_score_route_needs_the_token(call, monkeypatch):
    monkeypatch.setenv("ANALYSIS_TOKEN", "secret")
    r = TestClient(app).post("/emotion/score", json={"session_id": SID})
    assert r.status_code == 401


@needs_ffmpeg
def test_real_features_from_a_real_clip(tmp_path):
    """The default measurer on a converted clip, end to end (no fakes)."""
    from app.main import measure_emotion

    wav = tmp_path / "a.wav"
    t = np.arange(16_000 * 4) / 16_000
    x = 0.3 * sum(np.sin(k * 2 * np.pi * 150 * t) / k for k in range(1, 9)) / 4
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16_000)
        w.writeframes((x * 32767).astype(np.int16).tobytes())
    out = measure_emotion(wav, 3, 36)
    assert out["ml"] is None and out["features"]["pitch_median_hz"] == pytest.approx(150, abs=3)
    assert set(SCALES) <= set(DELTA_KEYS)
