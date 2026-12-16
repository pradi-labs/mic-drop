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


def test_parse_marks_non_words_and_skips_a_one_off_filler_word():
    t = parse_response(SAMPLE)
    # "Um" is a non-word: always counted. "you know" once is normal speech, not a habit, and
    # "so I think" runs straight on, so that "so" is a real word.
    assert [w.text for w in t.words if w.filler] == ["Um,"]
    assert t.filler_count() == 1 and t.non_word_count() == 1
    assert t.filler_word_counts() == {}
    assert len(t.spoken_words()) == 11
    assert t.text.startswith("Um, so")


def spoken(text_gaps):
    """[(word, gap before)] -> parsed transcript, 0.2 s per word."""
    words, t = [], 0.0
    for text, gap in text_gaps:
        t += gap
        words.append({"word": text, "start": t, "end": t + 0.2})
        t += 0.2
    return parse_response({"text": "", "words": words})


def habit(text_gaps, times=3):
    """The same stretch said `times` times, a sentence apart."""
    return [(w, gap if k or not n else 0.5) for n in range(times) for k, (w, gap) in
            enumerate(text_gaps)]  # fmt: skip


def test_context_fillers_count_only_in_filler_context():
    # Each case repeated 3 times, so the habit threshold is met when the context is right.
    cases = {
        "comma after": ([("So,", 0), ("we", 0.05), ("left.", 0.05)], 3),
        "pause after": ([("so", 0), ("we", 0.5), ("left.", 0.05)], 3),
        "filler after": ([("so", 0), ("um", 0.05), ("yes.", 0.05)], 6),  # 3 so + 3 um
        "real word": ([("so", 0), ("the", 0.05), ("jump", 0.05), ("felt", 0.05), ("so", 0.05),
                       ("big.", 0.05)], 0),
        "like as a verb": ([("I", 0), ("like", 0.05), ("it.", 0.05)], 0),
        "like with commas": ([("it", 0), ("was,", 0.05), ("like,", 0.05), ("huge.", 0.05)], 3),
        "right as a tag": ([("figured", 0), ("out,", 0.05), ("right?", 0.05), ("Yes.", 0.05)], 3),
        "the right moment": ([("the", 0), ("right", 0.05), ("moment.", 0.05)], 0),
        "okay as a starter": ([("Okay,", 0), ("let's", 0.05), ("go.", 0.05)], 3),
        "it's okay": ([("it's", 0), ("okay", 0.05), ("now.", 0.05)], 0),
        "last word": ([("and", 0), ("so", 0.05)], 0),
    }  # fmt: skip
    for name, (text_gaps, n) in cases.items():
        assert spoken(habit(text_gaps)).filler_count() == n, name


def test_filler_words_count_only_as_a_habit_non_words_always():
    twice = spoken(habit([("So,", 0), ("we", 0.05), ("left.", 0.05)], times=2))
    assert twice.filler_count() == 0  # 2 is under the threshold of 3
    thrice = spoken(habit([("So,", 0), ("we", 0.05), ("left.", 0.05)], times=3))
    assert thrice.filler_word_counts() == {"so": 3}
    once = spoken([("Um,", 0), ("we", 0.05), ("left.", 0.05)])
    assert once.filler_count() == 1 and once.non_word_count() == 1


def test_each_filler_word_needs_its_own_habit():
    # 2 "so," + 2 "like," = 4 filler-like words, but neither is a habit on its own.
    t = spoken([("So,", 0), ("like,", 0.05), ("we", 0.05), ("So,", 0.5), ("like,", 0.05)])
    assert t.filler_count() == 0
    # "you know" three times is one habit of 3, counted once per use.
    t = spoken(habit([("you", 0), ("know,", 0.05), ("it", 0.05), ("works.", 0.05)]))
    assert t.filler_word_counts() == {"you know": 3} and t.filler_count() == 3


def test_prashasti_29_review_edge_cases():
    # 1. A real question isn't a filler tag; a tag on a statement still is.
    q = spoken([("Is", 0), ("that", 0.05), ("right?", 0.05), ("Is", 0.5), ("that", 0.05),
                ("right?", 0.05), ("Was", 0.5), ("I", 0.05), ("right?", 0.05)])  # fmt: skip
    assert q.filler_count() == 0
    tag = spoken(habit([("We", 0), ("figured", 0.05), ("it", 0.05), ("out,", 0.05),
                        ("right?", 0.05)]))  # fmt: skip
    assert tag.filler_word_counts() == {"right": 3}
    # Something before the question doesn't hide it (Prashasti's #31 review).
    lead = spoken(habit([("Okay,", 0), ("is", 0.05), ("that", 0.05), ("right?", 0.05)]))
    assert "right" not in lead.filler_word_counts()
    joined = spoken(habit([("And", 0), ("is", 0.05), ("that", 0.05), ("right?", 0.05)]))
    assert joined.filler_count() == 0
    # 2. "like so" is not filler; "so" followed by a non-word still is.
    assert (
        spoken(habit([("do", 0), ("it", 0.05), ("like", 0.05), ("so.", 0.05)])).filler_count() == 0
    )
    # 3. Spellings share one habit.
    t = spoken(
        [("Okay,", 0), ("we", 0.05), ("Okay,", 0.5), ("go", 0.05), ("Ok,", 0.5), ("now.", 0.05)]
    )
    assert t.filler_word_counts() == {"okay": 3}
    t = spoken([("achha", 0), ("acha", 0.5), ("achha", 0.5), ("done.", 0.05)])
    assert t.filler_word_counts() == {"achha": 3}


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
    [(150, 10), (145, 10), (155, 10), (144, 9), (160, 9), (130, 8), (165, 8), (125, 7), (175, 7),
     (115, 6), (185, 6), (110, 5), (190, 5), (100, 4), (205, 4), (95, 3), (215, 3), (85, 2),
     (225, 2), (80, 1), (230, 1), (79, 0), (231, 0), (70, 0), (250, 0)],
)  # fmt: skip
def test_score_bands(wpm, score):
    assert score_for(wpm) == score


def test_rate_on_a_minute_at_150():
    r = rate(parse_response(words_at(150, 60)))
    assert r["wpm"] == 150 and r["score"] == 10
    assert len(r["windows"]) == 4
    assert all(abs(w["wpm"] - 150) <= 8 for w in r["windows"])


def test_rate_excludes_fillers():
    data = words_at(150, 60)
    for i in range(0, len(data["words"]), 5):  # every 5th word is "um"
        data["words"][i]["word"] = "um"
    r = rate(parse_response(data))
    assert r["wpm"] == 120 and r["score"] == 7


def test_score_matches_the_rounded_wpm_on_the_card():
    # 144.6 wpm shows as 145, so it scores 10 like the card says, not 9.
    assert score_for(round(144.6)) == 10
    r = rate(parse_response(words_at(145, 60)))
    assert r["score"] == score_for(r["wpm"])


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
    assert t.filler_count() == 1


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
