"""Run the analysis on local clips (#13).

    uv run python -m app.cli fast.m4a slow.m4a monotone.m4a ...
    uv run python -m app.cli --json clip.m4a
    uv run python -m app.cli --prompt "Tell us about yourself" --words warm,sure clip.m4a

Emotion range calibration (#70): one neutral take and any number of emotion takes, each named
after its emotion (neutral.m4a, angry.m4a, aditya-sad-2.m4a). Pass the sentence ids you read so
the speaking rate can be measured. No Groq call.

    uv run python -m app.cli emotion --sentences s01,s02,s03 neutral.m4a angry.m4a sad.m4a
    uv run python -m app.cli emotion --json clips/*.m4a > features.json

Needs GROQ_API_KEY in your shell (not for `emotion`). Clips named after the #16 set (fast, slow, monotone, lively,
trailing-off, filler-heavy) also get a check: is the metric they were made to fail the lowest?
"""

import argparse
import json
import sys
import tempfile
from pathlib import Path

from app.audio import AudioError, to_wav
from app.metrics import emotion as em
from app.pipeline import analyze_wav
from app.transcribe import TranscribeError

# Which metric each #16 clip is meant to fail. "lively" should score well on melody instead.
EXPECTED = {
    "fast": "rate",
    "slow": "rate",
    "monotone": "melody",
    "trailing": "volume",
    "filler": "pause",
}


def expected_for(name: str) -> str | None:
    stem = Path(name).stem.lower()
    return next((metric for key, metric in EXPECTED.items() if key in stem), None)


def _cell(m: dict, key: str, fmt: str) -> str:
    if m.get("score") is None:
        return "-"
    value = m.get(key)
    return f"{m['score']} ({fmt.format(value)})" if value is not None else str(m["score"])


def _tonality_cell(m: dict) -> str:
    if m.get("score") is None:
        return m.get("status") or "-"
    up = m.get("upspeak_ratio")
    return f"{m['score']} ({round(up * 100)}% upspeak)" if up is not None else str(m["score"])


def row(name: str, r: dict) -> list[str]:
    m = r.get("metrics", {})
    expected = expected_for(name)
    if r.get("too_short"):
        verdict = "too short"
    elif expected:
        verdict = "ok" if r["weakest"] == expected else f"MISS (wanted {expected})"
    else:
        verdict = ""
    return [
        Path(name).name,
        f"{r['speaking_s']:.0f}s",
        _cell(m.get("rate", {}), "wpm", "{} wpm"),
        _cell(m.get("pause", {}), "fillers_per_min", "{} fillers/min"),
        _cell(m.get("melody", {}), "spread", "{} st"),
        _cell(m.get("volume", {}), "end_drop_db", "{} dB drop"),
        _tonality_cell(m.get("tonality", {})),
        r.get("weakest") or "-",
        verdict,
    ]


def print_table(rows: list[list[str]]) -> None:
    head = ["clip", "speech", "rate", "pause", "melody", "volume", "tonality", "weakest", "check"]
    widths = [max(len(str(x)) for x in col) for col in zip(head, *rows, strict=True)]
    for r in [head, *rows]:
        print("  ".join(str(x).ljust(w) for x, w in zip(r, widths, strict=True)).rstrip())


SEED = Path(__file__).resolve().parents[2] / "supabase" / "seed"
# The deltas shown in the emotion table, short names for the header.
SHOWN = {
    "pitch_mean_st": "pitch",
    "pitch_range_st": "range",
    "end_contour_st": "ends",
    "energy_db": "energy",
    "rate_pct": "rate%",
    "pause_pct": "pause%",
    "spectral_tilt_db": "tilt",
}


def emotion_for(name: str, ids: list[str]) -> str | None:
    """The emotion a clip is named after: the longest emotion id (or "neutral") in its file name."""
    stem = Path(name).stem.lower()
    found = [i for i in [*ids, "neutral"] if i in stem]
    return max(found, key=len) if found else None


def _num(x: float | None) -> str:
    return "-" if x is None else f"{x:+.1f}"


def emotion_main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(prog="app.cli emotion", description="Emotion range calibration.")
    p.add_argument("clips", nargs="+")
    p.add_argument("--sentences", default="", help="ids of the sentences read, e.g. s01,s02,s03")
    p.add_argument("--json", action="store_true", help="print every take's features and deltas")
    args = p.parse_args(argv)

    emotions = {e["id"]: e for e in json.loads((SEED / "emotions.json").read_text())}
    texts = {s["id"]: s for s in json.loads((SEED / "emotion_sentences.json").read_text())}
    ids = [i.strip() for i in args.sentences.split(",") if i.strip()]
    unknown = [i for i in ids if i not in texts]
    if unknown:
        print(f"unknown sentence ids: {', '.join(unknown)}", file=sys.stderr)
        return 1
    syllables = sum(texts[i]["syllables"] for i in ids) if ids else None

    takes: dict[str, dict] = {}
    for clip in args.clips:
        label = emotion_for(clip, list(emotions))
        if label is None:
            print(f"{clip}: name it after its emotion (or neutral)", file=sys.stderr)
            continue
        with tempfile.TemporaryDirectory() as d:
            wav = Path(d) / "audio.wav"
            try:
                to_wav(Path(clip), wav)
            except AudioError as e:
                print(f"{clip}: {e}", file=sys.stderr)
                continue
            takes[clip] = {"emotion": label, "features": em.features(wav, len(ids) or 3, syllables)}
    neutral = next((t for t in takes.values() if t["emotion"] == "neutral"), None)
    if neutral is None:
        print("need a neutral take to compare against", file=sys.stderr)
        return 1

    for t in takes.values():
        if t["emotion"] != "neutral":
            t["deltas"] = em.deltas(neutral["features"], t["features"])
            t["match"] = em.profile_match(t["deltas"], emotions[t["emotion"]]["reference_profile"])
    by_emotion = {Path(c).stem: t["deltas"] for c, t in takes.items() if "deltas" in t}
    spread = em.distinctness(by_emotion)
    if args.json:
        print(
            json.dumps({"syllables": syllables, "takes": takes, "distinctness": spread}, indent=2)
        )
        return 0

    head = ["clip", "emotion", "speech", *SHOWN.values(), "match"]
    rows = []
    for clip, t in takes.items():
        f, d = t["features"], t.get("deltas", {})
        m = t.get("match", {}).get("match")
        rows.append(
            [
                Path(clip).name,
                t["emotion"],
                f"{f.get('speech_s') or 0:.0f}s",
                *(_num(d.get(k)) if d else "" for k in SHOWN),
                "" if "match" not in t else "-" if m is None else f"{round(m * 100)}%",
            ]
        )
    widths = [max(len(str(x)) for x in col) for col in zip(head, *rows, strict=True)]
    for r in [head, *rows]:
        print("  ".join(str(x).ljust(w) for x, w in zip(r, widths, strict=True)).rstrip())
    print("\nChange from the neutral take: pitch, range, ends and tilt in semitones or dB,")
    print("rate and pause in percent. match: how close to the emotion's reference profile.")
    if spread["score"] is not None:
        c = spread["closest"]
        print(f"Distinctness {spread['score']}/10. Most alike: {c['a']} and {c['b']}.")
    return 0


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["emotion"]:
        return emotion_main(argv[1:])
    p = argparse.ArgumentParser(description="Run Mic Drop analysis on local audio files.")
    p.add_argument("clips", nargs="+")
    p.add_argument("--json", action="store_true", help="print the full result for each clip")
    p.add_argument("--prompt", help="the prompt answered, for the Tonality judge")
    p.add_argument("--words", default="", help="the speaker's 5 words, comma separated")
    args = p.parse_args(argv)

    context = {
        "prompt": args.prompt,
        "five_words": [w.strip() for w in args.words.split(",") if w.strip()],
    }
    rows = []
    for clip in args.clips:
        with tempfile.TemporaryDirectory() as d:
            wav = Path(d) / "audio.wav"
            try:
                to_wav(Path(clip), wav)
                r = analyze_wav(wav, context=context)
            except (AudioError, TranscribeError) as e:
                print(f"{clip}: {e}", file=sys.stderr)
                continue
        if args.json:
            print(json.dumps({"clip": clip, **r}, indent=2))
        rows.append(row(clip, r))
    if not args.json and rows:
        print_table(rows)
    return 0 if rows else 1


if __name__ == "__main__":
    sys.exit(main())
