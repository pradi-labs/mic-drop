import json

from app.rescore import new_score, statements


def test_measured_metrics_use_todays_bands():
    assert new_score("rate", 4, {"wpm": 121})[0] == 7
    assert new_score("rate", 5, {"wpm": 150})[0] == 10
    assert new_score("melody", 3, {"spread": 2.81})[0] == 5
    assert new_score("volume", 3, {"end_drop_db": 3.2, "variety_db": 2.3})[0] == 3 + 3


def test_pause_recomputes_fillers_and_pauses_and_doubles_the_rest():
    clean = {"fillers_per_min": 0.5, "purposeful_per_min": 3.0, "deductions": {}}
    assert new_score("pause", 5, clean)[0] == 10
    # Old 5 with 1.5 fillers a minute (no deduction then) loses one point now.
    assert new_score("pause", 5, {**clean, "fillers_per_min": 1.5})[0] == 9
    messy = {"fillers_per_min": 5.0, "purposeful_per_min": 1.0,
             "deductions": {"placement": 1, "hesitation": 1}}  # fmt: skip
    assert new_score("pause", 0, messy)[0] == 0  # 10 - 5 - 4 - 2 - 2, floored


def test_tonality_doubles_caps_at_8_and_keeps_the_flat_cap():
    score, detail = new_score("tonality", 4, {"pitch_spread": 3.0})
    assert score == 8 and detail["rescored_from"] == 4
    assert new_score("tonality", 5, {"pitch_spread": 3.0})[0] == 8
    assert new_score("tonality", 3, {"pitch_spread": 1.5})[0] == 4


def test_tonality_capped_from_moves_to_the_new_scale():
    score, detail = new_score("tonality", 2, {"pitch_spread": 0.4, "capped_from": 3})
    assert score == 4 and detail["capped_from"] == 6 and detail["rescored_from"] == 2


def test_statements_skip_unscored_rows_and_quote_safely():
    rows = [
        {"recording_id": "a", "metric": "rate", "score": "4", "detail": json.dumps({"wpm": 150})},
        {"recording_id": "b", "metric": "tonality", "score": "", "detail": "{}"},
        {"recording_id": "c", "metric": "tonality", "score": "2",
         "detail": json.dumps({"pitch_spread": 3, "try": "Don't rush"})},
    ]  # fmt: skip
    out = statements(rows)
    assert len(out) == 2
    assert out[0].startswith("update public.scores set score = 10 where recording_id = 'a'")
    assert "Don''t rush" in out[1] and '"rescored_from": 2' in out[1]
