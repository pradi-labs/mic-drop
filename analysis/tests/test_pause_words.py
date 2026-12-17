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


def sentences(n: int, gap: float = 1.0, filler_every: int = 0) -> list[tuple[str, float]]:
    """n sentences of 8 words; a pause of `gap` after each full stop."""
    spec = []
    for s in range(n):
        for i in range(8):
            text = "end." if i == 7 else "word"
            if filler_every and (s * 8 + i) % filler_every == 0:
                spec.append(("um", 0.1))
            spec.append((text, gap if (i == 0 and s > 0) else 0.1))
    return spec


def test_well_paused_clean_speech_scores_10():
    r = pause(transcript(sentences(20)))
    assert r["fillers"] == 0
    assert r["purposeful_per_min"] >= 2.5
    assert r["score"] == 10


def test_filler_heavy_speech_loses_points():
    clean = pause(transcript(sentences(20)))
    heavy = pause(transcript(sentences(20, filler_every=4)))
    assert heavy["fillers_per_min"] > 7
    assert heavy["deductions"]["fillers"] == 6
    assert heavy["score"] < clean["score"]


def test_no_pauses_loses_purposeful_points():
    r = pause(transcript(sentences(20, gap=0.1)))
    assert r["purposeful_per_min"] == 0
    assert r["deductions"]["purposeful"] == 4


def test_mid_clause_pauses_and_dead_air():
    spec = [("I", 0), ("went", 0.1), ("to", 0.1), ("the", 1.0), ("shop.", 0.1), ("Then", 4.0),
            ("we", 0.1), ("left", 3.5), ("home.", 0.1)]  # fmt: skip
    found = pauses(transcript(spec))
    assert [p["purposeful"] for p in found] == [False, True, False]
    assert [p["dead_air"] for p in found] == [False, True, True]
    # Only 3 pauses: too few to judge placement by share, and 2 dead air is within DEAD_AIR_MAX.
    assert pause(transcript(spec))["deductions"]["placement"] == 0
    mostly_mid = spec + [("We", 1.0), ("got", 0.1), ("lost", 1.0), ("on", 0.1), ("the", 1.0),
                         ("way.", 0.1)]  # fmt: skip
    assert pause(transcript(mostly_mid))["deductions"]["placement"] == 2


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
                {"word": "three", "start": 1.8, "end": 2.1},
                {"word": "four", "start": 2.1, "end": 3.2},
            ],
        }
    )
    assert pauses(t) == []
    found = pauses(t, silences=[(0.4, 1.3), (2.15, 3.0)])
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
    found = pauses(t, silences=[(1.05, 1.75)])
    assert found == []  # under PAUSE_MIN_S
    found = pauses(t, silences=[(1.05, 1.9)])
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
    spec = [("I", 0), ("went", 0.1), ("to", 0.1), ("the", 1.0), ("shop.", 0.1), ("Then", 1.0),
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
    assert r["deductions"]["hesitation"] == 2


def test_clean_speech_has_no_hesitation_deduction():
    r = pause(transcript(sentences(20)))
    assert r["hesitations_per_min"] == 0 and r["deductions"]["hesitation"] == 0


def test_a_pause_under_0_8_s_is_rhythm_not_a_pause():
    # Picked by ear on a real take: 0.73 s sounded like rhythm, 0.81 s like a pause.
    spec = [("We", 0), ("shipped", 0.1), ("it.", 0.1), ("Then", 0.7), ("we", 0.1), ("rested.", 0.1),
            ("After", 0.85), ("that,", 0.1)]  # fmt: skip
    assert [p["after_word"] for p in pauses(transcript(spec))] == [5]


def test_a_short_gap_after_a_filler_is_still_hesitation():
    spec = [("I", 0), ("think", 0.1), ("um,", 0.1), ("we", 0.55), ("should", 0.1), ("go.", 0.1)]
    found = pauses(transcript(spec))
    assert len(found) == 1 and found[0]["hesitation"]


def _stretched(words):
    return parse_response(
        {"text": "", "words": [{"word": w, "start": a, "end": b} for w, a, b in words]}
    )


def test_a_pause_moves_to_the_sentence_end_whisper_ran_past():
    # Real take, 0:05.7: "And I mean it. [1.0 s] I think". Whisper starts "it." 0.14 s before the
    # silence, inside STRETCH_S, so the pause read as after "mean".
    t = _stretched([("And", 4.4, 5.3), ("I", 5.3, 5.4), ("mean", 5.4, 5.58), ("it.", 5.58, 5.88),
                    ("I", 5.88, 6.8), ("think", 6.8, 7.0)])  # fmt: skip
    [p] = pauses(t, silences=[(5.72, 6.76)])
    assert t.words[p["after_word"]].text == "it." and p["purposeful"]


def test_a_pause_moves_back_over_a_word_whisper_stretched_across_it():
    # Real take, 0:26.3: "first-hand. The [silence] first". Whisper's "The" spans the silence.
    t = _stretched([("it", 25.06, 25.38), ("first-hand.", 25.38, 26.46), ("The", 25.5, 27.46),
                    ("first", 27.46, 27.66), ("article", 27.66, 28.14)])  # fmt: skip
    [p] = pauses(t, silences=[(26.31, 27.2)])
    assert t.words[p["after_word"]].text == "first-hand." and p["purposeful"]


def test_a_real_mid_phrase_pause_stays_put():
    # Real take, 1:02.6: "more and more [pause] boring." Whisper starts "boring." 0.09 s before
    # the silence: too soon to have been said, so the pause stays before it.
    t = _stretched([("more", 61.44, 61.82), ("and", 61.82, 62.2), ("more", 62.2, 62.48),
                    ("boring.", 62.48, 63.64), ("Not", 64.76, 64.98)])  # fmt: skip
    [p] = pauses(t, silences=[(62.57, 63.4)])
    assert t.words[p["after_word"]].text == "more" and not p["purposeful"]


def test_a_pause_after_a_filler_stays_hesitation_even_when_whisper_stretched_the_filler():
    # Prashasti's #38 review: "I mean it. um [silence] I think", with "um" stretched over the
    # silence. It used to snap back to "it.": dropped at 0.6 s, purposeful at 0.9 s.
    t = _stretched([("I", 0.0, 0.1), ("mean", 0.1, 0.3), ("it.", 0.3, 0.5), ("um", 0.6, 1.9),
                    ("I", 1.9, 2.0), ("think", 2.0, 2.3)])  # fmt: skip
    for silence in [(0.9, 1.5), (0.9, 1.8)]:
        [p] = pauses(t, silences=[silence])
        assert t.words[p["after_word"]].text == "um" and p["hesitation"] and not p["purposeful"]
