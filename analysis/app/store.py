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
    def update_recording(self, recording_id: str, fields: dict) -> None: ...
    def download(self, path: str) -> bytes: ...
    def delete(self, path: str) -> None: ...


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

    def update_recording(self, recording_id: str, fields: dict) -> None:
        r = self._http.patch(
            "/rest/v1/recordings",
            params={"id": f"eq.{recording_id}"},
            json=fields,
            headers={"Prefer": "return=minimal"},
        )
        self._check(r, "updating the recording")

    def download(self, path: str) -> bytes:
        r = self._http.get(f"/storage/v1/object/{BUCKET}/{path}")
        return self._check(r, "downloading the audio").content

    def delete(self, path: str) -> None:
        r = self._http.request("DELETE", f"/storage/v1/object/{BUCKET}", json={"prefixes": [path]})
        self._check(r, "deleting the audio")


def store_from_env() -> Store:
    url = os.environ.get("SUPABASE_URL", "")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        raise StoreError("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set")
    return SupabaseStore(url, key)
