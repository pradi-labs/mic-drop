"""The daily practice reminder, sent as a web push notification.

The database works out who is due (claim_reminders in supabase/migrations); this encrypts and
sends. VAPID_PRIVATE_KEY signs each message, so a push service accepts only ours. Its public half
is NEXT_PUBLIC_VAPID_PUBLIC_KEY in the web app: a new pair means everyone signs up again.
"""

import json
import logging
import os
import re
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

from pywebpush import WebPushException, webpush

from app.store import Store

log = logging.getLogger("analysis")

TITLE = "Your mic is waiting"
BODY = "Today’s session takes 5 minutes."
WITH_STREAK = f"{BODY} Start now and keep your streak."
NO_STREAK = f"{BODY} Start now and begin a streak."

# A phone that's off gets it when it's back within 2 hours. Later than that, it's noise.
TTL_S = 2 * 60 * 60
TIMEOUT_S = 8
WORKERS = 10

# Browsers send us these addresses, so a made-up one could point the service anywhere. Only the
# real push services: Chrome and most Android browsers, Safari, Firefox, Edge.
PUSH_HOSTS = ("fcm.googleapis.com",)
PUSH_DOMAINS = (".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com")

Sender = Callable[[dict, str, str], int]  # (subscription, payload, key) -> HTTP status


def known_push_service(endpoint: str) -> bool:
    # urlsplit and the library that sends disagree about these: for https://evil.com\@good.com
    # one sees good.com and the other calls evil.com. No real push address has them.
    if re.search(r"[\\@\s]", endpoint):
        return False
    try:
        url = urlsplit(endpoint)
        port = url.port
    except ValueError:
        return False
    host = url.hostname or ""
    return (
        url.scheme == "https"
        and port in (None, 443)
        and (host in PUSH_HOSTS or host.endswith(PUSH_DOMAINS))
    )


def message(has_streak: bool) -> str:
    return json.dumps(
        {"title": TITLE, "body": WITH_STREAK if has_streak else NO_STREAK, "url": "/"}
    )


def send_push(sub: dict, payload: str, key: str) -> int:
    """The push service's status code; 0 when it couldn't be reached."""
    try:
        r = webpush(
            {"endpoint": sub["endpoint"], "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]}},
            data=payload,
            vapid_private_key=key,
            # A fresh dict each time: pywebpush writes the audience and expiry into it.
            vapid_claims={
                "sub": os.environ.get("VAPID_SUBJECT") or "https://mic-drop-coral.vercel.app"
            },
            ttl=TTL_S,
            timeout=TIMEOUT_S,
        )
        return r.status_code
    except WebPushException as e:
        return e.response.status_code if e.response is not None else 0
    except Exception as e:  # noqa: BLE001 - one bad subscription must not stop the others
        log.warning("reminder not sent: %s", type(e).__name__)
        return 0


def send_due(store: Store, sender: Sender, key: str) -> dict:
    """Send every reminder that's due and forget browsers that are gone."""
    subs = store.claim_reminders()

    def one(sub: dict) -> int:
        if not known_push_service(sub["endpoint"]):
            return 410  # never one of ours: drop it
        return sender(sub, message(sub["has_streak"]), key)

    with ThreadPoolExecutor(WORKERS) as pool:
        statuses = list(pool.map(one, subs))
    # 404 and 410: the person turned notifications off or removed the app.
    gone = [
        s["subscription_id"] for s, code in zip(subs, statuses, strict=True) if code in (404, 410)
    ]
    if gone:
        store.delete_push_subscriptions(gone)
    sent = sum(200 <= code < 300 for code in statuses)
    failed = len(subs) - sent - len(gone)
    if failed:
        log.error(
            "reminders: %d of %d failed, statuses %s", failed, len(subs), sorted(set(statuses))
        )
    return {"sent": sent, "removed": len(gone), "failed": failed}
