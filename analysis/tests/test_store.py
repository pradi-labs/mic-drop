"""SupabaseStore: a network failure is a StoreError, like an error reply (#44 review)."""

import httpx
import pytest

from app.store import StoreError, SupabaseStore


def store_where(fail) -> SupabaseStore:
    def handler(request: httpx.Request) -> httpx.Response:
        raise fail(request)

    s = SupabaseStore("https://example.supabase.co", "sb_secret_test")
    s._http = httpx.Client(base_url="https://example.supabase.co",
                           transport=httpx.MockTransport(handler))  # fmt: skip
    return s


@pytest.mark.parametrize(
    "fail",
    [lambda r: httpx.ConnectError("connection refused", request=r),
     lambda r: httpx.ReadTimeout("timed out", request=r)],
)  # fmt: skip
@pytest.mark.parametrize(
    "call",
    [lambda s: s.get_timezone("u"), lambda s: s.latest_focus_week("u"),
     lambda s: s.download("tmp/u/a.m4a"), lambda s: s.save_results({}, [])],
)  # fmt: skip
def test_network_failures_are_store_errors(fail, call):
    with pytest.raises(StoreError):
        call(store_where(fail))


def test_an_error_reply_is_still_a_store_error():
    s = SupabaseStore("https://example.supabase.co", "sb_secret_test")
    s._http = httpx.Client(base_url="https://example.supabase.co",
                           transport=httpx.MockTransport(lambda r: httpx.Response(500)))  # fmt: skip
    with pytest.raises(StoreError, match="500"):
        s.get_timezone("u")
