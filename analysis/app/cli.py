"""Run the analysis on local clips (#13).

    uv run python -m app.cli fast.m4a slow.m4a monotone.m4a ...
    uv run python -m app.cli --json clip.m4a
    uv run python -m app.cli --prompt "Tell us about yourself" --words warm,sure clip.m4a

Needs GROQ_API_KEY in your shell. Clips named after the #16 set (fast, slow, monotone, lively,
trailing-off, filler-heavy) also get a check: is the metric they were made to fail the lowest?
"""

import argparse
import json
import sys
import tempfile
from pathlib import Path

from app.audio import AudioError, to_wav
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


def main(argv: list[str] | None = None) -> int:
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
