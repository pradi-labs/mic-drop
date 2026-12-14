"""/analyze end to end with a fake Supabase: download, ffmpeg, duration, delete."""

import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app, get_analyzer, get_store
from app.store import StoreError
from app.transcribe import TranscribeError

RID = "0b6a3c1e-8d2f-4c55-9a51-2f6e7c1d9b10"
USER = "6f0c2c4e-1111-4222-8333-944455556666"
PATH = f"tmp/{USER}/{RID}.m4a"
HEADERS = {"Authorization": "Bearer secret"}

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")


class FakeStore:
    def __init__(self, row: dict | None, files: dict[str, bytes], fail_download=False):
        self.row = row
        self.files = files
        self.fail_download = fail_download
        self.updates: list[dict] = []

    def get_recording(self, recording_id):
        return dict(self.row) if self.row and self.row["id"] == recording_id else None

    def update_recording(self, recording_id, fields):
        self.updates.append(fields)
        self.row.update(fields)

    def download(self, path):
        if self.fail_download:
            raise StoreError("boom")
        return self.files[path]

    def delete(self, path):
        self.files.pop(path, None)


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
    return {"id": RID, "user_id": USER, "tmp_audio_path": PATH, "status": "uploaded",
            "duration_s": 36.4, **kw}  # fmt: skip


def fake_analyzer(wav):
    return {"analyzer_version": "test", "metrics": {}, "weakest": None}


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
    r = run(store)
    assert r.status_code == 200
    assert r.json()["duration_s"] == 61.2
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
def test_returns_the_analysis(run, tmp_path):
    store = FakeStore(row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store)
    assert r.status_code == 200
    assert r.json()["analysis"]["analyzer_version"] == "test"


@needs_ffmpeg
def test_transcript_failure_keeps_the_copy_for_a_retry(run, tmp_path):
    def broken(wav):
        raise TranscribeError("The free transcription limit is used up for now.", 429)

    store = FakeStore(row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store, analyzer=broken)
    assert r.status_code == 503
    assert "limit" in r.json()["detail"]
    assert store.row["status"] == "failed"
    assert PATH in store.files


@needs_ffmpeg
def test_a_bug_in_a_metric_marks_the_take_failed_and_keeps_the_copy(run, tmp_path):
    def buggy(wav):
        return 1 / 0

    store = FakeStore(row(), {PATH: clip(tmp_path, 3.0)})
    r = run(store, analyzer=buggy)
    assert r.status_code == 500
    assert "went wrong" in r.json()["detail"]
    assert store.row["status"] == "failed"
    assert store.row["error"].startswith("analysis: ZeroDivisionError")
    assert PATH in store.files
