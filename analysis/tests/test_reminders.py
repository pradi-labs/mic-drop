"""The practice reminder: who gets which message, and what happens to dead subscriptions."""

import base64
import http.server
import json
import threading

import http_ece
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app import reminders
from app.main import app, get_push_sender, get_store
from app.store import StoreError

HEADERS = {"Authorization": "Bearer secret"}


def sub(n, endpoint="https://fcm.googleapis.com/fcm/send/x", has_streak=True):
    return {"subscription_id": f"s{n}", "endpoint": endpoint, "p256dh": "k", "auth": "a",
            "has_streak": has_streak}  # fmt: skip


class FakeStore:
    def __init__(self, subs, fail=False):
        self.subs, self.fail, self.deleted, self.claims = subs, fail, [], 0

    def claim_reminders(self):
        self.claims += 1
        if self.fail:
            raise StoreError("boom")
        return self.subs

    def delete_push_subscriptions(self, ids):
        self.deleted += ids


@pytest.fixture
def call(monkeypatch):
    monkeypatch.setenv("ANALYSIS_TOKEN", "secret")
    monkeypatch.setenv("VAPID_PRIVATE_KEY", "key")

    def run(store, sender=lambda *a: 201, headers=HEADERS):
        app.dependency_overrides[get_store] = lambda: store
        app.dependency_overrides[get_push_sender] = lambda: sender
        return TestClient(app).post("/reminders/send", headers=headers)

    yield run
    app.dependency_overrides.clear()


def test_wording_depends_on_the_streak(call):
    got = {}

    def sender(s, payload, key):
        got[s["subscription_id"]] = json.loads(payload)
        return 201

    r = call(FakeStore([sub(1), sub(2, has_streak=False)]), sender)
    assert r.json() == {"sent": 2, "removed": 0, "failed": 0}
    assert got["s1"]["title"] == "Your mic is waiting"
    assert got["s1"]["body"] == "Today’s session takes 5 minutes. Start now and keep your streak."
    assert got["s2"]["body"] == "Today’s session takes 5 minutes. Start now and begin a streak."


def test_gone_browsers_are_forgotten_and_failures_kept(call):
    codes = {"s1": 201, "s2": 410, "s3": 404, "s4": 500, "s5": 0}
    store = FakeStore([sub(n) for n in range(1, 6)])
    r = call(store, lambda s, *_: codes[s["subscription_id"]])
    assert r.json() == {"sent": 1, "removed": 2, "failed": 2}
    assert store.deleted == ["s2", "s3"]


def test_only_real_push_services_are_called(call):
    called = []
    store = FakeStore([sub(1, "https://169.254.169.254/latest"), sub(2)])
    call(store, lambda s, *_: called.append(s["subscription_id"]) or 201)
    assert called == ["s2"] and store.deleted == ["s1"]


@pytest.mark.parametrize("url,ok", [
    ("https://fcm.googleapis.com/fcm/send/abc", True),
    ("https://web.push.apple.com/abc", True),
    ("https://updates.push.services.mozilla.com/wpush/v2/abc", True),
    ("https://wns2-pn1p.notify.windows.com/w/?token=abc", True),
    ("http://fcm.googleapis.com/abc", False),
    ("https://fcm.googleapis.com:8443/abc", False),
    ("https://fcm.googleapis.com.evil.com/abc", False),
    ("https://fcm.googleapis.com@evil.com/abc", False),
    ("https://evil.com\\@fcm.googleapis.com/abc", False),
    ("https://evil.com\\.push.apple.com/abc", False),
    ("https://user@fcm.googleapis.com/abc", False),
    ("https://fcm.googleapis.com/a b", False),
    ("https://fcm.googleapis.com\n/abc", False),
    ("https://evilpush.apple.com/abc", False),
    ("https://localhost/abc", False),
    ("https://[bad", False),
    ("", False),
])  # fmt: skip
def test_known_push_service(url, ok):
    assert reminders.known_push_service(url) is ok


def test_needs_the_token_and_the_key(call, monkeypatch):
    store = FakeStore([sub(1)])
    assert call(store, headers={}).status_code == 401
    monkeypatch.delenv("VAPID_PRIVATE_KEY")
    assert call(store).status_code == 503
    assert store.claims == 0  # today's reminders aren't used up


def test_nobody_due_and_database_down(call):
    assert call(FakeStore([])).json() == {"sent": 0, "removed": 0, "failed": 0}
    assert call(FakeStore([], fail=True)).status_code == 502


def b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def test_a_browser_can_read_the_real_message():
    """The real encryption: a local stand-in for the push service gets it, a browser's keys open it."""
    seen = {}

    class Push(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            seen.update(
                headers=self.headers, body=self.rfile.read(int(self.headers["Content-Length"]))
            )
            self.send_response(201)
            self.end_headers()

        def log_message(self, *a):
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Push)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser, ours, auth = ec.generate_private_key(ec.SECP256R1()), ec.generate_private_key(
        ec.SECP256R1()
    ), b"0123456789abcdef"  # fmt: skip
    point = browser.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    s = {
        "endpoint": f"http://127.0.0.1:{server.server_port}/x",
        "p256dh": b64(point),
        "auth": b64(auth),
    }
    key = b64(ours.private_numbers().private_value.to_bytes(32, "big"))
    try:
        assert reminders.send_push(s, reminders.message(True), key) == 201
    finally:
        server.shutdown()
        server.server_close()
    text = http_ece.decrypt(
        seen["body"], private_key=browser, auth_secret=auth, version="aes128gcm"
    )
    assert json.loads(text)["title"] == "Your mic is waiting"
    assert seen["headers"]["TTL"] == "7200"
    assert seen["headers"]["Authorization"].startswith("vapid ")


def test_broken_keys_are_a_failure_not_a_crash():
    assert reminders.send_push(sub(1), "{}", "not a key") == 0
