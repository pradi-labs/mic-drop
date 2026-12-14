"""Transcript parsing, filler marking and the Rate score (#11). No live Groq calls."""

import httpx
import pytest

from app.metrics.rate import rate, score_for
from app.transcribe import TranscribeError, parse_response, transcribe

# Shape of a Groq verbose_json response with word and segment timestamps.
SAMPLE = {
    "text": " Um, so I think, you know, the best part was the team.",
    "segments": [{"id": 0, "start": 0.0, "end": 4.2, "text": " Um, so I think..."}],
    "words": [
        {"word": "Um,", "start": 0.0, "end": 0.3},
        {"word": "so", "start": 0.4, "end": 0.6},
        {"word": "I", "start": 0.7, "end": 0.8},
        {"word": "think,", "start": 0.8, "end": 1.1},
        {"word": "you", "start": 1.2, "end": 1.3},
        {"word": "know,", "start": 1.3, "end": 1.5},
        {"word": "the", "start": 1.8, "end": 1.9},
        {"word": "best", "start": 1.9, "end": 2.2},
        {"word": "part", "start": 2.2, "end": 2.5},
        {"word": "was", "start": 2.5, "end": 2.7},
        {"word": "the", "start": 2.7, "end": 2.8},
        {"word": "team.", "start": 2.8, "end": 3.2},
    ],
}


def test_parse_marks_fillers_and_counts_phrases_once():
    t = parse_response(SAMPLE)
    assert [w.text for w in t.words if w.filler] == ["Um,", "so", "you", "know,"]
    assert t.filler_count() == 3  # um, so, "you know"
    assert len(t.spoken_words()) == 8
    assert t.text.startswith("Um, so")


def test_parse_tolerates_missing_words_and_blank_tokens():
    t = parse_response({"text": "hi", "words": [{"word": " ", "start": 0, "end": 0.1}]})
    assert t.words == [] and t.filler_count() == 0


def words_at(wpm: float, seconds: float) -> dict:
    """A transcript of evenly spaced, non-filler words at the given pace."""
    n = round(wpm * seconds / 60)
    step = seconds / n
    words = [{"word": "word", "start": i * step, "end": i * step + step * 0.8} for i in range(n)]
    words[-1]["end"] = seconds
    return {"text": "word " * n, "words": words}


@pytest.mark.parametrize(
    ("wpm", "score"),
    [(150, 5), (130, 5), (165, 5), (125, 4), (175, 4), (115, 3), (190, 3), (100, 2), (205, 2),
     (85, 1), (225, 1), (70, 0), (250, 0)],
)  # fmt: skip
def test_score_bands(wpm, score):
    assert score_for(wpm) == score


def test_rate_on_a_minute_at_150():
    r = rate(parse_response(words_at(150, 60)))
    assert r["wpm"] == 150 and r["score"] == 5
    assert len(r["windows"]) == 4
    assert all(abs(w["wpm"] - 150) <= 8 for w in r["windows"])


def test_rate_excludes_fillers():
    data = words_at(150, 60)
    for i in range(0, len(data["words"]), 5):  # every 5th word is "um"
        data["words"][i]["word"] = "um"
    r = rate(parse_response(data))
    assert r["wpm"] == 120 and r["score"] == 4


def test_rate_empty_transcript():
    assert rate(parse_response({"text": ""}))["score"] is None


def test_short_last_window_is_dropped():
    r = rate(parse_response(words_at(150, 33)))  # 15 + 15 + 3 s
    assert len(r["windows"]) == 2


def fake_client(status=200, json=None, headers=None):
    def handler(request: httpx.Request) -> httpx.Response:
        body = request.content
        assert b'name="model"' in body and b"whisper-large-v3-turbo" in body
        assert b"timestamp_granularities[]" in body and b"verbose_json" in body
        assert request.headers["authorization"] == "Bearer test-key"
        return httpx.Response(status, json=json or {}, headers=headers or {})

    return httpx.Client(transport=httpx.MockTransport(handler))


def test_transcribe_sends_the_right_request(tmp_path):
    wav = tmp_path / "a.wav"
    wav.write_bytes(b"RIFF")
    t = transcribe(wav, api_key="test-key", client=fake_client(json=SAMPLE))
    assert t.filler_count() == 3


def test_transcribe_rate_limit_message(tmp_path):
    wav = tmp_path / "a.wav"
    wav.write_bytes(b"RIFF")
    client = fake_client(status=429, json={"error": {}}, headers={"retry-after": "30"})
    with pytest.raises(TranscribeError) as e:
        transcribe(wav, api_key="test-key", client=client)
    assert e.value.status == 429 and "30 s" in str(e.value)


def test_transcribe_needs_a_key(tmp_path, monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    with pytest.raises(TranscribeError):
        transcribe(tmp_path / "a.wav")
