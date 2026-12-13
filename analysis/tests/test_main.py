from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_analyze_needs_token(monkeypatch):
    monkeypatch.setenv("ANALYSIS_TOKEN", "secret")
    assert client.post("/analyze", json={"recording_id": "x"}).status_code == 401
    bad = client.post(
        "/analyze", json={"recording_id": "x"}, headers={"Authorization": "Bearer nope"}
    )
    assert bad.status_code == 401


def test_analyze_with_token_gets_past_the_check(monkeypatch):
    # Past the token check, with no Supabase settings the service answers 503.
    monkeypatch.setenv("ANALYSIS_TOKEN", "secret")
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    r = client.post(
        "/analyze", json={"recording_id": "x"}, headers={"Authorization": "Bearer secret"}
    )
    assert r.status_code == 503


def test_no_token_configured_refuses_everyone(monkeypatch):
    monkeypatch.delenv("ANALYSIS_TOKEN", raising=False)
    r = client.post("/analyze", json={"recording_id": "x"}, headers={"Authorization": "Bearer "})
    assert r.status_code == 401


def test_analyze_token_in_x_header_with_hf_authorization(monkeypatch):
    monkeypatch.setenv("ANALYSIS_TOKEN", "secret")
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    ok = client.post(
        "/analyze",
        json={"recording_id": "x"},
        headers={"Authorization": "Bearer hf_abc", "X-Analysis-Token": "secret"},
    )
    assert ok.status_code == 503
    bad = client.post(
        "/analyze",
        json={"recording_id": "x"},
        headers={"Authorization": "Bearer secret", "X-Analysis-Token": "nope"},
    )
    assert bad.status_code == 401
