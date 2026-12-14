"""Pause score and the Word choice card (#12), on hand-made transcripts."""

from app.metrics.pause import pause, pauses
from app.metrics.words import word_choice
from app.transcribe import parse_response


def transcript(spec: list[tuple[str, float]], word_s: float = 0.3):
    """spec: (word, gap before it in seconds). Words last word_s each."""
    words, t = [], 0.0
    for text, gap in spec:
        t += gap
        words.append({"word": text, "start": t, "end": t + word_s})
        t += word_s
    return parse_response({"text": " ".join(w for w, _ in spec), "words": words})


def sentences(n: int, gap: float = 0.7, filler_every: int = 0) -> list[tuple[str, float]]:
    """n sentences of 8 words; a pause of `gap` after each full stop."""
    spec = []
    for s in range(n):
        for i in range(8):
            text = "end." if i == 7 else "word"
            if filler_every and (s * 8 + i) % filler_every == 0:
                spec.append(("um", 0.1))
            spec.append((text, gap if (i == 0 and s > 0) else 0.1))
    return spec


def test_well_paused_clean_speech_scores_5():
    r = pause(transcript(sentences(20)))
    assert r["fillers"] == 0
    assert r["purposeful_per_min"] >= 4
    assert r["score"] == 5


def test_filler_heavy_speech_loses_points():
    clean = pause(transcript(sentences(20)))
    heavy = pause(transcript(sentences(20, filler_every=4)))
    assert heavy["fillers_per_min"] > 7
    assert heavy["deductions"]["fillers"] == 3
    assert heavy["score"] < clean["score"]


def test_no_pauses_loses_purposeful_points():
    r = pause(transcript(sentences(20, gap=0.1)))
    assert r["purposeful_per_min"] == 0
    assert r["deductions"]["purposeful"] == 2


def test_mid_clause_pauses_and_dead_air():
    spec = [("I", 0), ("went", 0.1), ("to", 0.1), ("the", 1.0), ("shop.", 0.1), ("Then", 4.0),
            ("we", 0.1), ("left", 3.5), ("home.", 0.1)]  # fmt: skip
    found = pauses(transcript(spec))
    assert [p["purposeful"] for p in found] == [False, True, False]
    assert [p["dead_air"] for p in found] == [False, True, True]
    assert pause(transcript(spec))["deductions"]["placement"] == 1


def test_gap_after_a_filler_is_not_purposeful():
    found = pauses(transcript([("so", 0), ("um,", 0.1), ("then", 0.8), ("yes.", 0.1)]))
    assert len(found) == 1 and found[0]["purposeful"] is False


def test_silences_find_pauses_whisper_stretched_over():
    # Whisper stretched "one." over the silence after it, so there's no word gap at all.
    t = parse_response(
        {
            "text": "one. two, three four",
            "words": [
                {"word": "one.", "start": 0.0, "end": 1.4},
                {"word": "two,", "start": 1.4, "end": 1.8},
                {"word": "three", "start": 1.8, "end": 2.9},
                {"word": "four", "start": 2.9, "end": 3.2},
            ],
        }
    )
    assert pauses(t) == []
    found = pauses(t, silences=[(0.4, 1.3), (2.1, 2.8)])
    assert [(p["after_word"], p["purposeful"]) for p in found] == [(0, True), (2, False)]


def test_a_word_stretched_back_over_a_silence_counts_as_after_it():
    # "Then" really starts at 1.5 s; Whisper says 1.0 s, just before the silence.
    t = parse_response(
        {
            "text": "done. Then go",
            "words": [
                {"word": "done.", "start": 0.0, "end": 0.6},
                {"word": "Then", "start": 1.0, "end": 1.8},
                {"word": "go", "start": 1.8, "end": 2.1},
            ],
        }
    )
    found = pauses(t, silences=[(1.05, 1.5)])
    assert found == []  # under PAUSE_MIN_S
    found = pauses(t, silences=[(1.05, 1.7)])
    assert [(p["after_word"], p["purposeful"]) for p in found] == [(0, True)]


def test_silences_outside_the_speech_or_too_short_are_not_pauses():
    t = transcript([("one.", 0.5), ("two.", 0.1), ("three.", 0.1)])  # speech 0.5 to 1.6 s
    lead_in, short, tail = (0.0, 0.5), (0.85, 1.05), (1.6, 3.0)
    assert pauses(t, silences=[lead_in, short, tail]) == []


def test_empty_transcript():
    assert pause(transcript([]))["score"] is None
    assert word_choice(transcript([]))["words"] == 0


def test_word_choice_counts():
    sentence = (
        "I think the project was really good and really useful . Maybe we did kind of a lot of "
        "stuff , I guess the team was really good"
    )
    text = sentence.split()
    wc = word_choice(transcript([(w, 0.05) for w in text]))
    assert {h["text"] for h in wc["hedges"]} == {"i think", "maybe", "i guess"}
    assert {v["text"] for v in wc["vague"]} == {"kind of", "a lot", "stuff"}
    assert wc["overused"][0]["text"] == "really"
    assert wc["overused"][0]["count"] == 3
    assert 0 < wc["variety"] <= 1
    # indices point at the right words in the transcript
    really = wc["overused"][0]["words"]
    assert all(text[i] == "really" for i in really)


def test_variety_is_lower_for_repetitive_speech():
    varied = " ".join(f"topic{i}" for i in range(120)).split()
    repetitive = ("good team good work good team " * 20).split()
    v = word_choice(transcript([(w, 0.05) for w in varied]))["variety"]
    r = word_choice(transcript([(w, 0.05) for w in repetitive]))["variety"]
    assert v == 1.0 and r < 0.2


def test_half_the_pauses_mid_clause_is_not_penalised():
    # 2 pauses: one after a full stop, one mid-phrase (50%, under the 60% cut-off).
    spec = [("I", 0), ("went", 0.1), ("to", 0.1), ("the", 0.8), ("shop.", 0.1), ("Then", 0.8),
            ("we", 0.1), ("left.", 0.1)]  # fmt: skip
    r = pause(transcript(spec))
    assert r["mid_clause_share"] == 0.5
    assert r["deductions"]["placement"] == 0


def test_pauses_right_after_fillers_are_hesitation():
    # 3 "um, [pause]" in about 20 s: hesitation, not mid-clause, and over 2 a minute.
    spec = []
    for _ in range(3):
        spec += [
            ("I", 0.1),
            ("think", 0.1),
            ("um,", 0.1),
            ("we", 0.8),
            ("should", 0.1),
            ("go.", 0.1),
        ]
        spec += [("word", 0.1)] * 15
    r = pause(transcript(spec))
    assert r["hesitations_per_min"] > 2
    assert r["mid_clause_share"] == 0
    assert r["deductions"]["hesitation"] == 1


def test_clean_speech_has_no_hesitation_deduction():
    r = pause(transcript(sentences(20)))
    assert r["hesitations_per_min"] == 0 and r["deductions"]["hesitation"] == 0
