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


def test_silences_filter_out_gaps_that_are_not_silent():
    spec = [("one.", 0), ("two.", 0.8), ("three.", 0.8)]
    t = transcript(spec)
    assert len(pauses(t)) == 2
    # Only the first gap (0.3 to 1.1 s) is really silent.
    assert len(pauses(t, silences=[(0.3, 1.1)])) == 1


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
