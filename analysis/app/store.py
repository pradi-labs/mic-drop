"""Supabase access for the analysis service: the `recordings` row and the temporary audio file.

Uses the REST and Storage APIs directly with the secret (service-role) key, which skips row
security. That key lives only in the Space's secrets: never in web/ or in git.

Env:
  SUPABASE_URL               https://<ref>.supabase.co
  SUPABASE_SERVICE_ROLE_KEY  the secret key (sb_secret_...) or the legacy service_role JWT
"""

import functools
import os
from datetime import date
from typing import Protocol

import httpx

BUCKET = "recordings"


class StoreError(Exception):
    """Supabase refused or couldn't be reached (an error reply, a dropped connection, a timeout)."""


def _network_errors_as_store_errors(cls):
    """Every public method raises StoreError for a network failure too, not only for an error
    reply (_check). Callers handle StoreError (retry, keep the file, never fail a scored take);
    an httpx.ConnectError or TimeoutException would slip past them (#44 review)."""

    def wrap(fn):
        @functools.wraps(fn)
        def call(*args, **kwargs):
            try:
                return fn(*args, **kwargs)
            except httpx.HTTPError as e:
                raise StoreError(f"{fn.__name__}: {type(e).__name__}: {e}"[:300]) from e

        return call

    for name, fn in list(vars(cls).items()):
        if callable(fn) and not name.startswith("_"):
            setattr(cls, name, wrap(fn))
    return cls


class Store(Protocol):
    def get_recording(self, recording_id: str) -> dict | None: ...
    def update_recording(
        self, recording_id: str, fields: dict, unless_done: bool = False
    ) -> bool: ...
    def download(self, path: str) -> bytes: ...
    def delete(self, path: str) -> None: ...
    def save_results(self, analysis: dict, scores: list[dict]) -> None: ...
    def get_results(self, recording_id: str) -> dict: ...
    def get_context(self, user_id: str, prompt_id: str | None) -> dict: ...
    def get_timezone(self, user_id: str) -> str | None: ...
    def latest_focus_week(self, user_id: str, on: date | None = None) -> dict | None: ...
    def focus_history(self, user_id: str, on: date) -> list[dict]: ...
    def start_focus_week(self, row: dict) -> dict: ...
    def set_focus_week(self, row: dict) -> dict: ...
    def get_exercise(self, exercise_id: str) -> dict | None: ...
    def get_score(self, recording_id: str, metric: str) -> dict | None: ...
    def get_usual_pace(self, user_id: str) -> float | None: ...
    def get_marks(self, recording_id: str) -> object: ...
    def save_exercise_session(self, row: dict) -> dict: ...
    def get_exercise_session(self, recording_id: str) -> dict | None: ...
    def get_emotion_session(self, session_id: str) -> dict | None: ...
    def get_emotion_takes(self, session_id: str) -> list[dict]: ...
    def get_emotions(self, ids: list[str]) -> list[dict]: ...
    def get_emotion_sentences(self, ids: list[str]) -> list[dict]: ...
    def claim_emotion_session(self, session_id: str, now: str, stale_before: str) -> bool: ...
    def update_emotion_session(self, session_id: str, fields: dict) -> None: ...
    def save_emotion_take(self, row: dict) -> None: ...
    def update_emotion_take(self, recording_id: str, fields: dict) -> None: ...
    def claim_reminders(self) -> list[dict]: ...
    def delete_push_subscriptions(self, ids: list[str]) -> None: ...


@_network_errors_as_store_errors
class SupabaseStore:
    def __init__(self, url: str, key: str, timeout: float = 30.0):
        headers = {"apikey": key}
        # New secret keys go in `apikey` only; the legacy service_role key is a JWT and also
        # goes in Authorization.
        if key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {key}"
        self._http = httpx.Client(base_url=url.rstrip("/"), headers=headers, timeout=timeout)

    def _check(self, r: httpx.Response, what: str) -> httpx.Response:
        if r.is_error:
            raise StoreError(f"{what} failed ({r.status_code}): {r.text[:200]}")
        return r

    def get_recording(self, recording_id: str) -> dict | None:
        r = self._http.get(
            "/rest/v1/recordings",
            params={
                "id": f"eq.{recording_id}",
                "select": "id,user_id,kind,tmp_audio_path,status,duration_s,prompt_id,exercise_id,"
                "emotion_session_id,emotion",
            },
        )
        rows = self._check(r, "reading the recording").json()
        return rows[0] if rows else None

    def update_recording(self, recording_id: str, fields: dict, unless_done: bool = False) -> bool:
        """Update the row. With unless_done, a row that's already done is left alone; returns
        whether a row changed."""
        params = {"id": f"eq.{recording_id}", "select": "id"}
        if unless_done:
            params["status"] = "neq.done"
        r = self._http.patch(
            "/rest/v1/recordings",
            params=params,
            json=fields,
            headers={"Prefer": "return=representation"},
        )
        return bool(self._check(r, "updating the recording").json())

    def download(self, path: str) -> bytes:
        r = self._http.get(f"/storage/v1/object/{BUCKET}/{path}")
        return self._check(r, "downloading the audio").content

    def delete(self, path: str) -> None:
        r = self._http.request("DELETE", f"/storage/v1/object/{BUCKET}", json={"prefixes": [path]})
        self._check(r, "deleting the audio")

    def save_results(self, analysis: dict, scores: list[dict]) -> None:
        """Upsert, so a retry overwrites instead of duplicating (scores are unique per metric)."""
        merge = {"Prefer": "resolution=merge-duplicates,return=minimal"}
        r = self._http.post(
            "/rest/v1/analyses",
            params={"on_conflict": "recording_id"},
            json=analysis,
            headers=merge,
        )
        self._check(r, "saving the analysis")
        if scores:
            r = self._http.post(
                "/rest/v1/scores",
                params={"on_conflict": "recording_id,metric"},
                json=scores,
                headers=merge,
            )
            self._check(r, "saving the scores")

    def get_context(self, user_id: str, prompt_id: str | None) -> dict:
        """For the Tonality judge: the prompt's text and the speaker's 5 words."""
        r = self._http.get(
            "/rest/v1/profiles", params={"id": f"eq.{user_id}", "select": "five_words"}
        )
        rows = self._check(r, "reading the profile").json()
        context = {"five_words": (rows[0].get("five_words") or []) if rows else [], "prompt": None}
        if prompt_id:
            r = self._http.get(
                "/rest/v1/prompts", params={"id": f"eq.{prompt_id}", "select": "text"}
            )
            rows = self._check(r, "reading the prompt").json()
            context["prompt"] = rows[0]["text"] if rows else None
        return context

    def get_timezone(self, user_id: str) -> str | None:
        r = self._http.get(
            "/rest/v1/profiles", params={"id": f"eq.{user_id}", "select": "timezone"}
        )
        rows = self._check(r, "reading the timezone").json()
        return rows[0].get("timezone") if rows else None

    def latest_focus_week(self, user_id: str, on: date | None = None) -> dict | None:
        """The newest focus week; with `on`, the newest that has started by that day."""
        params = {
            "user_id": f"eq.{user_id}",
            "select": "id,metric,start_date,baseline_recording_id",
            "order": "start_date.desc,created_at.desc",
            "limit": "1",
        }
        if on is not None:
            params["start_date"] = f"lte.{on.isoformat()}"
        r = self._http.get("/rest/v1/focus_weeks", params=params)
        rows = self._check(r, "reading the focus week").json()
        return rows[0] if rows else None

    def focus_history(self, user_id: str, on: date) -> list[dict]:
        """The focus rows that have started by that day, newest first: a year of weekly ones."""
        r = self._http.get(
            "/rest/v1/focus_weeks",
            params={
                "user_id": f"eq.{user_id}",
                "start_date": f"lte.{on.isoformat()}",
                "select": "metric,start_date,baseline_recording_id",
                "order": "start_date.desc,created_at.desc",
                "limit": "52",
            },
        )
        return self._check(r, "reading the focus history").json()

    def start_focus_week(self, row: dict) -> dict:
        r = self._http.post(
            "/rest/v1/focus_weeks", json=row, headers={"Prefer": "return=representation"}
        )
        return self._check(r, "starting the focus week").json()[0]

    def set_focus_week(self, row: dict) -> dict:
        """Insert, or replace the focus that starts on the same day (a Performance's, #116)."""
        r = self._http.post(
            "/rest/v1/focus_weeks",
            params={"on_conflict": "user_id,start_date"},
            json=row,
            headers={"Prefer": "resolution=merge-duplicates,return=representation"},
        )
        return self._check(r, "saving the focus").json()[0]

    def get_exercise(self, exercise_id: str) -> dict | None:
        r = self._http.get(
            "/rest/v1/exercises",
            params={
                "id": f"eq.{exercise_id}",
                "select": "id,metric,check_type,check_params,in_app,green_room",
            },
        )
        rows = self._check(r, "reading the exercise").json()
        return rows[0] if rows else None

    def get_score(self, recording_id: str, metric: str) -> dict | None:
        r = self._http.get(
            "/rest/v1/scores",
            params={"recording_id": f"eq.{recording_id}", "metric": f"eq.{metric}",
                    "select": "score,value,detail"},
        )  # fmt: skip
        rows = self._check(r, "reading the baseline score").json()
        return rows[0] if rows else None

    def get_usual_pace(self, user_id: str) -> float | None:
        """Words a minute on the latest Performance, or on the latest scored take without one."""
        for only in ({"recordings.kind": "eq.performance"}, {}):
            r = self._http.get(
                "/rest/v1/scores",
                params={"user_id": f"eq.{user_id}", "metric": "eq.rate", "value": "gt.0",
                        "select": "value,recordings!inner(kind)", **only,
                        "order": "created_at.desc", "limit": "1"},
            )  # fmt: skip
            rows = self._check(r, "reading the usual pace").json()
            if rows:
                return float(rows[0]["value"])
        return None

    def get_marks(self, recording_id: str) -> object:
        """When each card was tapped, and its words (#134). Read on its own, so other takes don't need the column."""
        r = self._http.get(
            "/rest/v1/recordings", params={"id": f"eq.{recording_id}", "select": "marks"}
        )
        rows = self._check(r, "reading the card taps").json()
        return rows[0]["marks"] if rows else None

    def save_exercise_session(self, row: dict) -> dict:
        """Upsert on recording_id (unique), so a retry overwrites instead of adding a day."""
        r = self._http.post(
            "/rest/v1/exercise_sessions",
            params={"on_conflict": "recording_id"},
            json=row,
            headers={"Prefer": "resolution=merge-duplicates,return=representation"},
        )
        return self._check(r, "saving the exercise").json()[0]

    def get_exercise_session(self, recording_id: str) -> dict | None:
        r = self._http.get(
            "/rest/v1/exercise_sessions",
            params={"recording_id": f"eq.{recording_id}",
                    "select": "exercise_id,local_date,passed,result"},
        )  # fmt: skip
        rows = self._check(r, "reading the exercise").json()
        return rows[0] if rows else None

    # ---------- Emotion range (#70) ----------
    def get_emotion_session(self, session_id: str) -> dict | None:
        r = self._http.get(
            "/rest/v1/emotion_sessions",
            params={"id": f"eq.{session_id}",
                    "select": "id,user_id,sentence_ids,emotions,local_date,status,range_score,"
                              "distinctness,result,error,scoring_started_at"},
        )  # fmt: skip
        rows = self._check(r, "reading the emotion session").json()
        return rows[0] if rows else None

    def get_emotion_takes(self, session_id: str) -> list[dict]:
        r = self._http.get(
            "/rest/v1/emotion_takes",
            params={"session_id": f"eq.{session_id}",
                    "select": "recording_id,emotion,features,ml,score,created_at,recordings(created_at)",
                    "order": "created_at.asc"},
        )  # fmt: skip
        rows = self._check(r, "reading the emotion takes").json()
        for row in rows:  # when it was recorded, for which take is the latest
            row["recorded_at"] = (row.pop("recordings", None) or {}).get("created_at")
        return rows

    def get_emotions(self, ids: list[str]) -> list[dict]:
        r = self._http.get(
            "/rest/v1/emotions",
            params={"id": f"in.({','.join(ids)})",
                    "select": "id,label,category,cue,ml_label,reference_profile"},
        )  # fmt: skip
        return self._check(r, "reading the emotions").json()

    def get_emotion_sentences(self, ids: list[str]) -> list[dict]:
        r = self._http.get(
            "/rest/v1/emotion_sentences",
            params={"id": f"in.({','.join(ids)})", "select": "id,text,syllables"},
        )
        return self._check(r, "reading the sentences").json()

    def claim_emotion_session(self, session_id: str, now: str, stale_before: str) -> bool:
        """Move the session to "scoring" if no live run has it: it's waiting ("recording"),
        failed, or its claim is older than stale_before. True when this run got it."""
        r = self._http.patch(
            "/rest/v1/emotion_sessions",
            params={
                "id": f"eq.{session_id}",
                "or": f"(status.in.(recording,failed),and(status.eq.scoring,"
                      f"scoring_started_at.lt.{stale_before}))",
                "select": "id",
            },
            json={"status": "scoring", "scoring_started_at": now, "error": None},
            headers={"Prefer": "return=representation"},
        )  # fmt: skip
        return bool(self._check(r, "claiming the emotion session").json())

    def update_emotion_session(self, session_id: str, fields: dict) -> None:
        r = self._http.patch(
            "/rest/v1/emotion_sessions", params={"id": f"eq.{session_id}"}, json=fields
        )
        self._check(r, "saving the emotion session")

    def save_emotion_take(self, row: dict) -> None:
        """Upsert on recording_id (unique), so a retry overwrites instead of adding a take."""
        r = self._http.post(
            "/rest/v1/emotion_takes",
            params={"on_conflict": "recording_id"},
            json=row,
            headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
        )
        self._check(r, "saving the emotion take")

    def update_emotion_take(self, recording_id: str, fields: dict) -> None:
        r = self._http.patch(
            "/rest/v1/emotion_takes", params={"recording_id": f"eq.{recording_id}"}, json=fields
        )
        self._check(r, "saving the emotion take score")

    # ---------- Practice reminders ----------
    def claim_reminders(self) -> list[dict]:
        """The browsers to remind now. Claiming marks them handled, so nobody is reminded twice."""
        r = self._http.post("/rest/v1/rpc/claim_reminders", json={})
        return self._check(r, "reading the reminders due").json()

    def delete_push_subscriptions(self, ids: list[str]) -> None:
        r = self._http.delete("/rest/v1/push_subscriptions", params={"id": f"in.({','.join(ids)})"})
        self._check(r, "removing old push subscriptions")

    def get_results(self, recording_id: str) -> dict:
        rid = {"recording_id": f"eq.{recording_id}"}
        a = self._http.get("/rest/v1/analyses", params={**rid, "select": "*"})
        s = self._http.get(
            "/rest/v1/scores",
            params={**rid, "select": "metric,score,value,basis,detail,user_agrees"},
        )
        rows = self._check(a, "reading the analysis").json()
        return {
            "analysis": rows[0] if rows else None,
            "scores": self._check(s, "reading the scores").json(),
        }


def store_from_env() -> Store:
    url = os.environ.get("SUPABASE_URL", "")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        raise StoreError("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set")
    return SupabaseStore(url, key)
