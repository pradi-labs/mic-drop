"""/analyze end to end with a fake Supabase: download, ffmpeg, duration, delete."""

import shutil
import subprocess
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import exercises
from app.focus import local_today, monday
from app.main import app, get_analyzer, get_store
from app.store import StoreError
from app.transcribe import TranscribeError

RID = "0b6a3c1e-8d2f-4c55-9a51-2f6e7c1d9b10"
USER = "6f0c2c4e-1111-4222-8333-944455556666"
PATH = f"tmp/{USER}/{RID}.m4a"
HEADERS = {"Authorization": "Bearer secret"}

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")


class FakeStore:
    def __init__(self, row: dict | None, files: dict[str, bytes], fail_download=False,
                 fail_save=False):  # fmt: skip
        self.row = row
        self.files = files
        self.fail_download = fail_download
        self.fail_save = fail_save
        self.updates: list[dict] = []
        self.analyses: dict[str, dict] = {}
        self.scores: dict[tuple[str, str], dict] = {}
        self.weeks: list[dict] = []
        self.timezone = "Asia/Kolkata"
        self.exercises = {
            "R1-pace-lock": {
                "id": "R1-pace-lock",
                "metric": "rate",
                "check_type": "wpm_band",
                "check_params": {"min_wpm": 125, "max_wpm": 155},
                "in_app": True,
            },
            "P1-swap-the-um": {
                "id": "P1-swap-the-um",
                "metric": "pause",
                "check_type": "filler_rate",
                "check_params": {"max_per_min": 2, "or_below_baseline_ratio": 0.5},
                "in_app": True,
            },
        }
        self.baseline_scores: dict[tuple[str, str], dict] = {}
        self.sessions: dict[str, dict] = {}
        self.usual_pace: float | None = None
        self.marks: object = None

    def get_recording(self, recording_id):
        return dict(self.row) if self.row and self.row["id"] == recording_id else None

    def update_recording(self, recording_id, fields, unless_done=False):
        if unless_done and self.row["status"] == "done":
            return False  # like PATCH ...&status=neq.done matching no row
        self.updates.append(fields)
        self.row.update(fields)
        return True

    def download(self, path):
        if self.fail_download or path not in self.files:  # Supabase: 404 -> StoreError
            raise StoreError("boom")
        return self.files[path]

    def delete(self, path):
        self.files.pop(path, None)

    def save_results(self, analysis, scores):
        if self.fail_save:
            raise StoreError("boom")
        self.analyses[analysis["recording_id"]] = analysis  # upserts, like Supabase
        for s in scores:
            self.scores[(s["recording_id"], s["metric"])] = s

    def get_context(self, user_id, prompt_id):
        return {"prompt": "Tell us about yourself", "five_words": ["warm"]}

    def get_timezone(self, user_id):
        return self.timezone

    def latest_focus_week(self, user_id, on=None):
        mine = [w for w in self.weeks if w["user_id"] == user_id
                and (on is None or w["start_date"] <= on.isoformat())]  # fmt: skip
        return max(mine, key=lambda w: w["start_date"]) if mine else None

    def focus_history(self, user_id, on):
        mine = [w for w in self.weeks if w["user_id"] == user_id
                and w["start_date"] <= on.isoformat()]  # fmt: skip
        return sorted(mine, key=lambda w: w["start_date"], reverse=True)

    def start_focus_week(self, row):
        if any((w["user_id"], w["start_date"]) == (row["user_id"], row["start_date"])
               for w in self.weeks):  # fmt: skip
            raise StoreError("starting the focus week failed (409): duplicate key")  # the index
        self.weeks.append({**row, "id": f"week-{len(self.weeks) + 1}"})
        return self.weeks[-1]

    def set_focus_week(self, row):
        key = (row["user_id"], row["start_date"])
        self.weeks = [w for w in self.weeks if (w["user_id"], w["start_date"]) != key]
        self.weeks.append({**row, "id": f"week-{len(self.weeks) + 1}"})
        return self.weeks[-1]

    def get_exercise(self, exercise_id):
        return self.exercises.get(exercise_id)

    def get_score(self, recording_id, metric):
        return self.baseline_scores.get((recording_id, metric))

    def get_usual_pace(self, user_id):
        return self.usual_pace

    def get_marks(self, recording_id):
        return self.marks

    def save_exercise_session(self, row):
        self.sessions[row["recording_id"]] = {**row, "id": "session-1"}  # upsert on recording_id
        return self.sessions[row["recording_id"]]

    def get_exercise_session(self, recording_id):
        return self.sessions.get(recording_id)

    def get_results(self, recording_id):
        return {
            "analysis": self.analyses.get(recording_id),
            "scores": [s for (r, _), s in self.scores.items() if r == recording_id],
        }


def clip(tmp_path: Path, seconds: float, ext: str = "m4a") -> bytes:
    """A real encoded clip, like the phone uploads: a 220 Hz tone."""
    out = tmp_path / f"clip.{ext}"
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi",
         "-i", f"sine=frequency=220:duration={seconds}", "-ac", "1", str(out)],
        check=True,
    )  # fmt: skip
    return out.read_bytes()


def row(**kw) -> dict:
    return {"id": RID, "user_id": USER, "kind": "daily", "tmp_audio_path": PATH,
            "status": "uploaded", "duration_s": 36.4, **kw}  # fmt: skip


def fake_analyzer(wav, context=None):
    return {
        "analyzer_version": "test",
        "duration_s": 3.0,
        "speaking_s": 40.0,
        "transcript": {"text": "hi", "words": [{"text": "hi", "start": 0, "end": 0.2,
                                                 "filler": False, "kind": None}]},
        "word_choice": {"hedges": 0},
        "checks": [],
        "too_short": False,
        "metrics": {
            "rate": {"score": 5, "wpm": 150, "words": 100},
            "pause": {"score": 4, "fillers_per_min": 1.5, "deductions": {"fillers": 1}},
            "melody": {"score": 3, "spread": 2.6, "track": [0.1, 0.2, None]},
            "volume": {"score": None, "status": "too noisy to judge", "checks": []},
        },
        "weakest": "melody",
    }  # fmt: skip


def too_short_analyzer(wav, context=None):
    r = fake_analyzer(wav)
    return {**r, "speaking_s": 4.0, "too_short": True, "metrics": {}, "weakest": None}


@pytest.fixture
def run(monkeypatch):
    monkeypatch.setenv("ANALYSIS_TOKEN", "secret")
    client = TestClient(app)

    def _run(store, recording_id=RID, analyzer=None):
        app.dependency_overrides[get_store] = lambda: store
        app.dependency_overrides[get_analyzer] = lambda: analyzer or fake_analyzer
        try:
            return client.post("/analyze", json={"recording_id": recording_id}, headers=HEADERS)
        finally:
            app.dependency_overrides.clear()

    return _run


@needs_ffmpeg
@pytest.mark.parametrize("ext", ["m4a", "webm"])
def test_measures_duration_and_deletes_the_copy(run, tmp_path, ext):
    path = f"tmp/{USER}/{RID}.{ext}"
    store = FakeStore(row(tmp_audio_path=path), {path: clip(tmp_path, 3.0, ext)})
    r = run(store)
    assert r.status_code == 200, r.text
    assert r.json()["duration_s"] == pytest.approx(3.0, abs=0.1)
    assert store.row["status"] == "done"
    assert store.row["duration_s"] == pytest.approx(3.0, abs=0.1)
    assert store.row["tmp_audio_path"] is None
    assert path not in store.files
    assert store.updates[0]["status"] == "processing"


def test_already_done_returns_saved_result(run):
    store = FakeStore(row(status="done", duration_s=61.2, tmp_audio_path=None), {})
    store.save_results({"recording_id": RID, "features": {"weakest": "rate"}},
                       [{"recording_id": RID, "metric": "rate", "score": 2}])  # fmt: skip
    r = run(store)
    assert r.status_code == 200
    assert r.json()["duration_s"] == 61.2
    assert r.json()["analysis"]["features"]["weakest"] == "rate"
    assert r.json()["scores"][0]["score"] == 2
    assert store.updates == []


def test_unknown_recording_is_404(run):
    assert run(FakeStore(None, {})).status_code == 404


def test_bad_id_is_422(run):
    assert run(FakeStore(row(), {}), recording_id="x").status_code == 422


def test_missing_copy_is_410(run):
    assert run(FakeStore(row(tmp_audio_path=None), {})).status_code == 410


def test_refuses_a_path_outside_the_users_folder(run):
    other = "tmp/someone-else/file.m4a"
    store = FakeStore(row(tmp_audio_path=other), {other: b"theirs"})
    assert run(store).status_code == 422
    assert other in store.files  # never downloaded or deleted
    assert store.row["status"] == "failed"


def test_download_failure_keeps_the_copy_for_a_retry(run):
    store = FakeStore(row(), {PATH: b"x"}, fail_download=True)
    assert run(store).status_code == 502
    assert PATH in store.files
    assert store.row["status"] == "failed"
    assert store.row["tmp_audio_path"] == PATH


@needs_ffmpeg
def test_unreadable_file_fails_and_is_deleted(run):
    store = FakeStore(row(), {PATH: b"not audio at all"})
    assert run(store).status_code == 422
    assert store.row["status"] == "failed"
    assert PATH not in store.files


def test_no_supabase_config_is_503(run, monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    client = TestClient(app)
    r = client.post("/analyze", json={"recording_id": RID}, headers=HEADERS)
    assert r.status_code == 503


@needs_ffmpeg
def test_saves_one_analysis_and_five_scores(run, tmp_path):
    store = FakeStore(row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store)
    assert r.status_code == 200
    a = store.analyses[RID]
    assert a["user_id"] == USER and a["analyzer_version"] == "test"
    assert a["transcript"]["words"][0]["kind"] is None
    assert a["pitch_track"] == [0.1, 0.2, None]  # moved out of melody's detail
    assert a["features"]["weakest"] == "melody" and a["features"]["too_short"] is False
    assert "metrics" not in a["features"]
    s = {m: v for (_, m), v in store.scores.items()}
    assert set(s) == {"rate", "pause", "melody", "volume", "tonality"}
    assert (s["rate"]["score"], s["rate"]["value"]) == (5, 150)
    assert s["pause"]["value"] == 1.5 and s["pause"]["detail"]["deductions"] == {"fillers": 1}
    assert s["melody"]["value"] == 2.6 and "track" not in s["melody"]["detail"]
    assert s["volume"]["score"] is None and s["volume"]["detail"]["status"] == "too noisy to judge"
    assert "checks" not in s["volume"]["detail"]  # saved once, in features.checks
    assert a["features"]["checks"] == []
    assert s["tonality"]["basis"] == "judgement" and s["tonality"]["score"] is None
    assert all(v["basis"] == "measured" for m, v in s.items() if m != "tonality")
    assert r.json()["scores"] == list(s.values())
    assert store.row["status"] == "done" and PATH not in store.files


@needs_ffmpeg
def test_running_a_take_again_changes_nothing(run, tmp_path):
    data = clip(tmp_path, 3.0)
    store = FakeStore(row(), {PATH: data})
    run(store)
    first = (dict(store.analyses), dict(store.scores))
    store.row.update(status="failed", tmp_audio_path=PATH)  # e.g. Retry after a late failure
    store.files[PATH] = data
    run(store)
    assert (store.analyses, store.scores) == first and len(store.scores) == 5


@needs_ffmpeg
def test_save_failure_keeps_the_copy_and_isnt_done(run, tmp_path):
    store = FakeStore(row(), {PATH: clip(tmp_path, 3.0)}, fail_save=True)
    r = run(store)
    assert r.status_code == 502
    assert store.row["status"] == "failed" and store.row["error"] == "couldn't save the result"
    assert PATH in store.files and store.row["tmp_audio_path"] == PATH


@needs_ffmpeg
def test_too_short_saves_the_transcript_and_no_scores(run, tmp_path):
    store = FakeStore(row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store, analyzer=too_short_analyzer)
    assert r.status_code == 200
    assert store.analyses[RID]["features"]["too_short"] is True
    assert store.analyses[RID]["transcript"]["text"] == "hi"
    assert store.scores == {} and r.json()["scores"] == []
    assert store.row["status"] == "done"


@needs_ffmpeg
def test_transcript_failure_keeps_the_copy_for_a_retry(run, tmp_path):
    def broken(wav, context=None):
        raise TranscribeError("The free transcription limit is used up for now.", 429)

    store = FakeStore(row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store, analyzer=broken)
    assert r.status_code == 503
    assert "limit" in r.json()["detail"]
    assert store.row["status"] == "failed"
    assert PATH in store.files


@needs_ffmpeg
def test_a_bug_in_a_metric_marks_the_take_failed_and_keeps_the_copy(run, tmp_path):
    def buggy(wav, context=None):
        return 1 / 0

    store = FakeStore(row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store, analyzer=buggy)
    assert r.status_code == 500
    assert "went wrong" in r.json()["detail"]
    assert store.row["status"] == "failed"
    assert store.row["error"].startswith("analysis: ZeroDivisionError")
    assert PATH in store.files


class OverlappingRun(FakeStore):
    """A first run finishes this take while ours is in flight: it saves, marks the row done
    and deletes the copy at the moment `finish_at` names."""

    def __init__(self, finish_at: str):
        super().__init__(row(status="processing"), {PATH: b"audio"})
        self.finish_at = finish_at

    def _finish(self):
        self.save_results({"recording_id": RID, "features": {"weakest": "rate"}},
                          [{"recording_id": RID, "metric": "rate", "score": 2}])  # fmt: skip
        self.row.update(status="done", duration_s=61.2, tmp_audio_path=None)
        self.files.clear()

    def get_recording(self, recording_id):
        rec = super().get_recording(recording_id)
        if self.finish_at == "after_load" and rec["status"] == "processing":
            self._finish()  # our snapshot still says processing
        return rec

    def download(self, path):
        if self.finish_at == "before_download":
            self._finish()
        return super().download(path)


@pytest.mark.parametrize("finish_at", ["after_load", "before_download"])
def test_an_overlapping_run_never_undoes_a_finished_take(run, finish_at):
    store = OverlappingRun(finish_at)
    r = run(store)
    assert r.status_code == 200, r.text
    assert r.json()["duration_s"] == 61.2
    assert [s["metric"] for s in r.json()["scores"]] == ["rate"]
    assert store.row["status"] == "done" and store.row.get("error") is None
    assert all(u.get("status") != "failed" for u in store.updates)


@needs_ffmpeg
def test_a_scored_take_starts_a_focus_week_and_the_next_keeps_it(run, tmp_path):
    store = FakeStore(row(kind="baseline"), {PATH: clip(tmp_path, 3.0)})
    r = run(store)
    assert r.status_code == 200
    started = r.json()["focus_week"]
    assert (started["metric"], started["baseline_recording_id"]) == ("melody", RID)
    assert started["start_date"] == local_today(store.timezone).isoformat()  # from today (#116)
    assert len(store.weeks) == 1

    second = "6f3b2b0e-0000-4000-8000-000000000002"
    path = f"tmp/{USER}/{second}.m4a"
    store.row = row(id=second, kind="baseline", tmp_audio_path=path)
    store.files[path] = clip(tmp_path, 3.0)
    r = run(store, recording_id=second)
    assert r.status_code == 200 and r.json()["focus_week"] is None
    assert len(store.weeks) == 1


@needs_ffmpeg
def test_a_performance_below_8_keeps_the_focus(run, tmp_path):
    # #144: the fake take scores Melody lowest (3), but Pause, the focus, is only at 4.
    store = FakeStore(row(kind="performance"), {PATH: clip(tmp_path, 3.0)})
    today = local_today(store.timezone)
    old = (today - timedelta(days=9)).isoformat()
    store.weeks = [{"user_id": USER, "metric": "pause", "start_date": old, "id": "w0"}]
    kept = run(store).json()["focus_week"]
    assert (kept["metric"], kept["start_date"]) == ("pause", today.isoformat())
    assert kept["baseline_recording_id"] == RID and len(store.weeks) == 2


@needs_ffmpeg
def test_a_focus_history_that_cant_be_read_never_fails_the_performance(run, tmp_path):
    class NoHistory(FakeStore):
        def focus_history(self, user_id, on):
            raise StoreError("boom")

    store = NoHistory(row(kind="performance"), {PATH: clip(tmp_path, 3.0)})
    r = run(store)
    assert r.status_code == 200 and r.json()["focus_week"] is None and store.weeks == []


@needs_ffmpeg
def test_a_performance_switches_the_focus_at_once(run, tmp_path):
    # #116: a focus that moves does so from the day of the Performance, not next Monday. Pause
    # has had its 4 Performances (#144).
    store = FakeStore(row(kind="performance"), {PATH: clip(tmp_path, 3.0)})
    today = local_today(store.timezone)
    store.weeks = [
        {"user_id": USER, "metric": "pause", "id": f"w{d}",
         "start_date": (today - timedelta(days=d)).isoformat()}
        for d in (28, 21, 14, 7)
    ]  # fmt: skip
    r = run(store)
    assert r.status_code == 200
    started = r.json()["focus_week"]
    assert (started["metric"], started["start_date"]) == ("melody", today.isoformat())
    assert store.latest_focus_week(USER, on=today)["metric"] == "melody"  # Stage shows it now

    second = "6f3b2b0e-0000-4000-8000-000000000002"
    path = f"tmp/{USER}/{second}.m4a"
    store.row = row(id=second, kind="performance", tmp_audio_path=path)
    store.files[path] = clip(tmp_path, 3.0)
    run(store, recording_id=second)
    todays = [w for w in store.weeks if w["start_date"] == today.isoformat()]
    assert len(todays) == 1 and todays[0]["baseline_recording_id"] == second  # newest wins


@needs_ffmpeg
def test_a_practice_take_after_the_performance_keeps_its_focus(run, tmp_path):
    # #101 review: a take from Record (a video's sound too) is `daily`, and isn't a set.
    store = FakeStore(row(kind="performance"), {PATH: clip(tmp_path, 3.0)})
    old = (monday(local_today(store.timezone)) - timedelta(days=7)).isoformat()
    store.weeks = [{"user_id": USER, "metric": "pause", "start_date": old, "id": "w0"}]
    run(store)
    picked = list(store.weeks)

    practice = "6f3b2b0e-0000-4000-8000-000000000003"
    path = f"tmp/{USER}/{practice}.wav"
    store.row = row(id=practice, kind="daily", tmp_audio_path=path)
    store.files[path] = clip(tmp_path, 3.0)
    r = run(store, recording_id=practice)
    assert r.status_code == 200 and r.json()["focus_week"] is None
    assert store.weeks == picked


def exercise_analyzer(measures: dict):
    calls = []

    def analyzer(wav, exercise=None, **kwargs):
        assert "context" not in kwargs  # no prompt lookup and no Tonality judge for exercises
        calls.append(exercise)
        return {"analyzer_version": "test", "duration_s": 3.0, "checks": [],
                "transcript": {"text": "", "words": []}, "timings_s": {},
                "exercise": {"check_type": exercise, "measures": measures}}  # fmt: skip

    analyzer.calls = calls
    return analyzer


def exercise_row(exercise_id="R1-pace-lock"):
    return row(kind="exercise", exercise_id=exercise_id)


@needs_ffmpeg
def test_exercise_takes_never_start_a_focus_week(run, tmp_path):
    store = FakeStore(exercise_row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store, analyzer=exercise_analyzer({"wpm": 140}))
    assert r.json()["focus_week"] is None and store.weeks == []


@needs_ffmpeg
def test_an_exercise_take_saves_one_session_and_no_scores(run, tmp_path):
    store = FakeStore(exercise_row(), {PATH: clip(tmp_path, 3.0)})
    analyzer = exercise_analyzer({"wpm": 142})
    r = run(store, analyzer=analyzer)
    assert r.status_code == 200, r.text
    assert analyzer.calls == ["wpm_band"]
    body = r.json()
    assert body["exercise"]["passed"] is True
    assert body["exercise"]["result"]["summary"] == "142 wpm, inside 125 to 155"
    assert body["scores"] == [] and store.scores == {}
    assert RID in store.analyses  # the transcript and measures are still kept
    s = store.sessions[RID]
    assert (s["user_id"], s["exercise_id"], s["passed"]) == (USER, "R1-pace-lock", True)
    assert len(s["local_date"]) == 10
    assert store.row["status"] == "done" and PATH not in store.files

    again = run(store, analyzer=analyzer)  # already done: the saved session comes back
    assert again.json()["exercise"] == body["exercise"] and len(analyzer.calls) == 1


@needs_ffmpeg
def test_swap_the_um_passes_on_half_the_baseline_rate(run, tmp_path):
    store = FakeStore(exercise_row("P1-swap-the-um"), {PATH: clip(tmp_path, 3.0)})
    base = "6f3b2b0e-0000-4000-8000-0000000000aa"
    store.weeks.append({"user_id": USER, "metric": "pause", "start_date": "2026-12-15",
                        "baseline_recording_id": base})  # fmt: skip
    store.baseline_scores[(base, "pause")] = {"value": 8.0}
    r = run(store, analyzer=exercise_analyzer({"fillers_per_min": 3.5, "fillers": 5}))
    result = r.json()["exercise"]
    assert result["passed"] is True  # over 2 a minute, but under half of 8
    assert result["result"]["baseline_target"] == 4.0


@needs_ffmpeg
def test_rush_and_land_reads_the_taps_and_the_usual_pace(run, tmp_path):
    from test_cards import MARKS, PARAMS, WORDS, story

    store = FakeStore(exercise_row("R5-rush-and-land"), {PATH: clip(tmp_path, 3.0)})
    store.exercises["R5-rush-and-land"] = {
        "id": "R5-rush-and-land", "metric": "rate", "check_type": "rush_and_land",
        "check_params": PARAMS, "in_app": True,
    }  # fmt: skip
    store.usual_pace, store.marks = 113.0, {"taps": MARKS, "words": WORDS}

    def analyzer(wav, exercise=None, context=None):
        return {"analyzer_version": "t", "duration_s": 240.0, "timings_s": {},
                "transcript": {"text": "", "words": story(fast=140, slow=90)},
                "exercise": {"check_type": exercise, "measures": {}}}  # fmt: skip

    body = run(store, analyzer=analyzer).json()["exercise"]
    assert body["passed"] is True
    assert body["result"]["fast_goal_wpm"] == 124 and len(body["result"]["cards"]) == 8


@needs_ffmpeg
def test_your_own_story_is_checked_by_its_moments_and_can_be_retried(run, tmp_path, monkeypatch):
    from test_cards import PARAMS
    from test_moments import WHY, story

    from app import moments

    store = FakeStore(exercise_row("R5-rush-and-land"), {PATH: clip(tmp_path, 3.0)})
    store.exercises["R5-rush-and-land"] = {
        "id": "R5-rush-and-land", "metric": "rate", "check_type": "rush_and_land",
        "check_params": PARAMS, "in_app": True,
    }  # fmt: skip
    store.marks = {"own": True}

    def analyzer(wav, exercise=None, context=None):
        return {"analyzer_version": "t", "duration_s": 110.0, "timings_s": {},
                "transcript": {"text": "", "words": story({2: 90, 6: 90})},
                "exercise": {"check_type": exercise, "measures": {}}}  # fmt: skip

    r = run(store, analyzer=analyzer)  # no Groq key in tests: the AI can't answer
    assert r.status_code == 503 and store.row["status"] == "failed"
    assert PATH in store.files and not store.sessions  # the take is kept and no try is used

    def picker(lines):
        return WHY

    monkeypatch.setattr(moments.check_story, "__defaults__", (picker,))
    body = run(store, analyzer=analyzer).json()["exercise"]
    assert body["passed"] is True and body["result"]["landed"] == 2
    assert PATH not in store.files


@needs_ffmpeg
def test_an_exercise_take_without_a_known_exercise_fails(run, tmp_path):
    store = FakeStore(exercise_row("nope"), {PATH: clip(tmp_path, 3.0)})
    r = run(store, analyzer=exercise_analyzer({}))
    assert r.status_code == 422
    assert store.row["status"] == "failed" and store.sessions == {}


@needs_ffmpeg
def test_an_exercise_the_app_doesnt_offer_is_refused(run, tmp_path):
    # An old link to a library exercise (#58): refused before any analysis, nothing saved.
    store = FakeStore(exercise_row("V2-land-the-last-word"), {PATH: clip(tmp_path, 3.0)})
    store.exercises["V2-land-the-last-word"] = {
        "id": "V2-land-the-last-word", "metric": "volume", "check_type": "end_drop",
        "check_params": {}, "in_app": False,
    }  # fmt: skip
    analyzer = exercise_analyzer({})
    r = run(store, analyzer=analyzer)
    assert r.status_code == 422
    assert analyzer.calls == []
    assert store.row["status"] == "failed" and store.sessions == {}


@needs_ffmpeg
def test_a_green_room_exercise_is_checked_like_the_apps_own(run, tmp_path):
    # Land the last word isn't one of the 5 (#58), but the Green Room offers it (#81).
    store = FakeStore(exercise_row("V2-land-the-last-word"), {PATH: clip(tmp_path, 3.0)})
    store.exercises["V2-land-the-last-word"] = {
        "id": "V2-land-the-last-word", "metric": "volume", "check_type": "end_drop",
        "check_params": {"max_db": 3}, "in_app": False, "green_room": True,
    }  # fmt: skip
    analyzer = exercise_analyzer({"end_drop_db": 2.5, "phrases": 6})
    r = run(store, analyzer=analyzer)
    assert r.status_code == 200, r.text
    assert analyzer.calls == ["end_drop"]
    assert r.json()["exercise"]["passed"] is True
    s = store.sessions[RID]
    assert (s["exercise_id"], s["passed"]) == ("V2-land-the-last-word", True)
    assert store.row["status"] == "done"


@needs_ffmpeg
def test_an_exercise_that_cant_be_saved_isnt_done(run, tmp_path):
    class NoSessions(FakeStore):
        def save_exercise_session(self, row):
            raise StoreError("boom")

    store = NoSessions(exercise_row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store, analyzer=exercise_analyzer({"wpm": 142}))
    assert r.status_code == 502
    assert store.row["status"] == "failed" and PATH in store.files


@needs_ffmpeg
def test_a_focus_week_that_cant_be_saved_never_fails_the_take(run, tmp_path):
    class NoWeeks(FakeStore):
        def latest_focus_week(self, user_id, on=None):
            raise StoreError("boom")

    store = NoWeeks(row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store)
    assert r.status_code == 200 and r.json()["focus_week"] is None
    assert store.row["status"] == "done"


@needs_ffmpeg
@pytest.mark.parametrize(
    "fails", ["get_timezone", "latest_focus_week", "start_focus_week", "set_focus_week"]
)
def test_a_focus_week_error_of_any_kind_never_fails_the_take(run, tmp_path, fails):
    def broken(*args, **kwargs):
        raise RuntimeError("anything at all")

    store = FakeStore(row(), {PATH: clip(tmp_path, 3.0)})
    setattr(store, fails, broken)
    r = run(store)
    assert r.status_code == 200
    # A practice take with no focus yet starts one; set_focus_week is only for a Performance.
    assert (r.json()["focus_week"] is None) == (fails != "set_focus_week")
    assert store.row["status"] == "done"
    assert PATH not in store.files and store.row["tmp_audio_path"] is None  # audio deleted


@needs_ffmpeg
def test_a_second_week_on_the_same_day_is_refused_and_the_take_still_finishes(run, tmp_path):
    class Racing(FakeStore):
        def latest_focus_week(self, user_id, on=None):
            return None  # both takes read "no week" before either saved one

    store = Racing(row(kind="baseline"), {PATH: clip(tmp_path, 3.0)})
    assert run(store).json()["focus_week"] is not None
    second = "6f3b2b0e-0000-4000-8000-000000000003"
    path = f"tmp/{USER}/{second}.m4a"
    store.row = row(id=second, kind="baseline", tmp_audio_path=path)
    store.files[path] = clip(tmp_path, 3.0)
    r = run(store, recording_id=second)
    assert r.status_code == 200 and r.json()["focus_week"] is None
    assert len(store.weeks) == 1 and path not in store.files


@needs_ffmpeg
def test_a_check_that_crashes_saves_the_take_as_not_checked(run, tmp_path, monkeypatch):
    def broken(params, m, baseline=None):
        raise KeyError("max_wpm")

    monkeypatch.setitem(exercises.CHECKS, "wpm_band", broken)
    store = FakeStore(exercise_row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store, analyzer=exercise_analyzer({"wpm": 142}))
    assert r.status_code == 200, r.text
    assert r.json()["exercise"]["passed"] is None
    assert store.sessions[RID]["passed"] is None
    assert store.row["status"] == "done" and PATH not in store.files
