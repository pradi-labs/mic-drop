"""Silent stretches in the audio itself (plan 1.4, Pause; used by Volume's phrases too).

Whisper stretches each word's timestamps over the silence after it, so gaps between words miss
most pauses: on the #16 clips word gaps found 0 to 4 pauses where the audio had 8 to 25. This
finds silence from loudness instead, against each clip's own noise floor, so a quiet room and a
noisy one both work.
"""

import wave
from pathlib import Path

import numpy as np

FRAME_S = 0.010  # one loudness value every 10 ms
# Silence = quieter than the noise floor plus this share of the gap up to speech level, with at
# least MIN_MARGIN_DB of room. Rough estimates, checked against ffmpeg's silencedetect.
MARGIN_SHARE = 0.35
MIN_MARGIN_DB = 6.0
BELOW_SPEECH_DB = 10.0  # silence is always at least this far under speech level
FLOOR_PERCENTILE = 10
SPEECH_PERCENTILE = 90
BRIDGE_S = 0.05  # a voiced blip shorter than this inside a silence (a click) doesn't break it
# Speech must stand this far above the room to tell pauses apart. Clean #16 takes: 21 to 28 dB.
# A cafe-level hiss (speech 7 dB over it on the monotone take) is below this: "can't tell", not "no pauses".
MIN_CONTRAST_DB = 10.0


def read_wav(path: Path) -> tuple[np.ndarray, int]:
    """Mono 16-bit WAV -> float samples in -1..1, sample rate."""
    with wave.open(str(path), "rb") as w:
        rate = w.getframerate()
        data = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2")
    return data.astype(np.float32) / 32768.0, rate


def frame_db(samples: np.ndarray, rate: int) -> np.ndarray:
    """RMS level of each 10 ms frame in dBFS."""
    n = int(rate * FRAME_S)
    frames = len(samples) // n
    if frames == 0:
        return np.array([], dtype=np.float32)
    rms = np.sqrt(np.mean(samples[: frames * n].reshape(frames, n) ** 2, axis=1))
    return 20 * np.log10(np.maximum(rms, 1e-6))


def contrast_db(db: np.ndarray) -> float:
    """Speech level minus the room's noise floor."""
    return float(np.percentile(db, SPEECH_PERCENTILE) - np.percentile(db, FLOOR_PERCENTILE))


def separable(db: np.ndarray) -> bool:
    """Is speech loud enough above the room to find silences? False in a noisy room, and in
    nonstop speech with no quiet moment at all."""
    return db.size > 0 and contrast_db(db) >= MIN_CONTRAST_DB


def threshold_db(db: np.ndarray) -> float:
    floor = float(np.percentile(db, FLOOR_PERCENTILE))
    speech = float(np.percentile(db, SPEECH_PERCENTILE))
    above_floor = floor + max(MIN_MARGIN_DB, MARGIN_SHARE * (speech - floor))
    # With no quiet stretches at all (nonstop speech) floor is near speech level: nothing is silent.
    return min(above_floor, speech - BELOW_SPEECH_DB)


def silent_runs(db: np.ndarray, threshold: float, min_s: float) -> list[tuple[float, float]]:
    quiet = db < threshold
    # Bridge short voiced blips inside a silence.
    bridge = int(BRIDGE_S / FRAME_S)
    edges = np.flatnonzero(np.diff(np.concatenate(([0], quiet.astype(np.int8), [0]))))
    runs = [(int(a), int(b)) for a, b in zip(edges[::2], edges[1::2], strict=True)]
    merged: list[list[int]] = []
    for a, b in runs:
        if merged and a - merged[-1][1] <= bridge:
            merged[-1][1] = b
        else:
            merged.append([a, b])
    return [
        (round(a * FRAME_S, 2), round(b * FRAME_S, 2))
        for a, b in merged
        if (b - a) * FRAME_S >= min_s
    ]


def silences(wav: Path, min_s: float = 0.25) -> list[tuple[float, float]] | None:
    """Silent stretches of min_s or longer: [(start_s, end_s)], in order.

    None when silence can't be told apart from speech (see separable()): callers fall back
    (Pause to gaps between words) instead of reading it as "no pauses at all".
    """
    samples, rate = read_wav(wav)
    db = frame_db(samples, rate)
    if not separable(db):
        return None
    return silent_runs(db, threshold_db(db), min_s)
