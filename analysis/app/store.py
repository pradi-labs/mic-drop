"""Supabase access for the analysis service: the `recordings` row and the temporary audio file.

Uses the REST and Storage APIs directly with the secret (service-role) key, which skips row
security. That key lives only in the Space's secrets: never in web/ or in git.

Env:
  SUPABASE_URL               https://<ref>.supabase.co
  SUPABASE_SERVICE_ROLE_KEY  the secret key (sb_secret_...) or the legacy service_role JWT
"""

import os
from typing import Protocol

import httpx

BUCKET = "recordings"


class StoreError(Exception):
    """Supabase refused or couldn't be reached."""


class Store(Protocol):
    def get_recording(self, recording_id: str) -> dict | None: ...
    def update_recording(
        self, recording_id: str, fields: dict, unless_done: bool = False
    ) -> bool: ...
    def download(self, path: str) -> bytes: ...
    def delete(self, path: str) -> None: ...
    def save_results(self, analysis: dict, scores: list[dict]) -> None: ...
    def get_results(self, recording_id: str) -> dict: ...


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
                "select": "id,user_id,tmp_audio_path,status,duration_s",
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
