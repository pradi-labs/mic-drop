"""SupabaseStore: a network failure is a StoreError, like an error reply (#44 review)."""

from datetime import date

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


def recording_store(reply: list) -> tuple[SupabaseStore, list[httpx.Request]]:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json=reply)

    s = SupabaseStore("https://example.supabase.co", "sb_secret_test")
    s._http = httpx.Client(base_url="https://example.supabase.co",
                           transport=httpx.MockTransport(handler))  # fmt: skip
    return s, seen


def test_this_weeks_focus_skips_next_weeks_saved_ahead():
    s, seen = recording_store([])
    s.latest_focus_week("u", on=date(2026, 12, 19))
    assert seen[0].url.params["start_date"] == "lte.2026-12-19"
    s.latest_focus_week("u")
    assert "start_date" not in seen[1].url.params


def test_the_focus_history_is_newest_first_up_to_today():
    s, seen = recording_store([{"metric": "melody", "start_date": "2026-12-14"}])
    assert s.focus_history("u", on=date(2026, 12, 19))[0]["metric"] == "melody"
    assert seen[0].url.params["start_date"] == "lte.2026-12-19"
    assert seen[0].url.params["order"].startswith("start_date.desc")


def test_next_weeks_focus_replaces_an_earlier_set_for_the_same_monday():
    s, seen = recording_store([{"id": "w1"}])
    assert s.set_focus_week({"user_id": "u", "start_date": "2026-12-21"}) == {"id": "w1"}
    assert seen[0].url.params["on_conflict"] == "user_id,start_date"
    assert "resolution=merge-duplicates" in seen[0].headers["prefer"]
