"""Melody / pitch variation (measured), plan 1.4. Issue #14.

Pitch (F0) every 10 ms with Praat (parselmouth), voiced frames only, in two passes so deep and
high voices both track well. Each frame becomes semitones from the speaker's own median pitch,
`12 * log2(f / median)`, so a 3-semitone swing sounds equally lively in any voice. The score is
the spread (standard deviation) of those semitones.

Contract with the pipeline (#13): `melody(wav) -> dict` with a "score" key (0 to 10, or None).
Thursday's tonality call uses `pitch_track(wav)` and `PitchTrack.end_direction(start, end)`.
All bands are rough estimates from plan 1.4, to be calibrated on real clips.
"""

from dataclasses import dataclass
from pathlib import Path

import numpy as np
import parselmouth

TIME_STEP_S = 0.01
# Pass 1: a range wide enough for any adult voice. Pass 2 narrows it around this speaker
# (floor = 0.75 x 15th percentile, ceiling = 1.5 x 85th percentile; verify on real clips).
FIRST_PASS_FLOOR_HZ = 75.0
FIRST_PASS_CEILING_HZ = 600.0
FLOOR_FACTOR, FLOOR_PERCENTILE = 0.75, 15
CEILING_FACTOR, CEILING_PERCENTILE = 1.5, 85

# Octave errors: a frame this far from the median of its neighbours is a tracking jump,
# not the voice (a true octave jump is 12 semitones).
OCTAVE_JUMP_ST = 9.0
NEIGHBOURS = 5  # frames on each side for that local median
# Longer stretches far below the speaker's median: creaky voice (vocal fry) on drawn-out words, or
# Praat halving the pitch. On the #16 clips the slow take had 20% of its frames about an octave
# below, while lively and normal speech never went more than 9 semitones under. Only the low
# side is cut: frames high above the median were real excited notes in the lively take.
CREAK_BELOW_ST = 10.0
# A siren (exercise M1) is sung, not spoken: it glides well above speech and its low end is real,
# so it gets a higher first-pass ceiling and keeps the frames far below its median.
GLIDE_CEILING_HZ = 1000.0

MIN_VOICED_S = 5.0  # less voiced speech than this: too little to judge

# Score from the spread (SD in semitones): (lowest spread, score), checked top down. Out of 10
# since #57: a 10 needs 4.5 or more, so a good take lands at 7 or 8.
BANDS = [
    (4.5, 10),
    (4.0, 9),
    (3.6, 8),
    (3.2, 7),
    (2.85, 6),
    (2.5, 5),
    (2.15, 4),
    (1.8, 3),
    (1.5, 2),
    (1.2, 1),
]
SING_SONG_ST = 6.0  # a note, not a penalty

# The scorecard's pitch line (plan 1.5: semitones every 20 ms).
TRACK_STEP_S = 0.02

# end_direction(): how the pitch moves over the last stretch of a span.
END_WINDOW_S = 0.5
END_MIN_FRAMES = 5
END_CHANGE_ST = 1.5  # rough estimate: smaller moves count as flat


@dataclass
class PitchTrack:
    """Voiced frames only: times in seconds, semitones from the speaker's median."""

    times: np.ndarray
    semitones: np.ndarray
    median_hz: float | None

    @property
    def voiced_s(self) -> float:
        return len(self.times) * TIME_STEP_S

    def spread(self) -> float | None:
        return float(np.std(self.semitones)) if len(self.semitones) else None

    def end_direction(self, start: float, end: float) -> dict:
        """How pitch moves over the last 500 ms of a span: "falling", "flat" or "rising".

        For Thursday's tonality call (upspeak: statements that rise at the end). The change is
        the fitted slope across that window, in semitones; None when too little was voiced.
        """
        lo = max(start, end - END_WINDOW_S)
        mask = (self.times >= lo) & (self.times <= end)
        if mask.sum() < END_MIN_FRAMES:
            return {"direction": None, "change_st": None}
        t, st = self.times[mask], self.semitones[mask]
        slope = np.polyfit(t, st, 1)[0] if np.ptp(t) > 0 else 0.0
        change = float(slope * (t[-1] - t[0]))
        if change >= END_CHANGE_ST:
            direction = "rising"
        elif change <= -END_CHANGE_ST:
            direction = "falling"
        else:
            direction = "flat"
        return {"direction": direction, "change_st": round(change, 1)}

    def percentile(self, q: float) -> float | None:
        return float(np.percentile(self.semitones, q)) if len(self.semitones) else None

    def line(self, duration_s: float) -> list[float | None]:
        """Semitones every 20 ms from 0 to duration_s; None where there's no voice (gaps)."""
        n = int(np.ceil(duration_s / TRACK_STEP_S))
        out: list[float | None] = [None] * n
        if not len(self.times):
            return out
        idx = np.floor(self.times / TRACK_STEP_S).astype(int)
        for i in np.unique(idx):
            if 0 <= i < n:
                out[i] = round(float(np.mean(self.semitones[idx == i])), 2)
        return out


def _f0(sound: parselmouth.Sound, floor: float, ceiling: float) -> tuple[np.ndarray, np.ndarray]:
    pitch = sound.to_pitch(time_step=TIME_STEP_S, pitch_floor=floor, pitch_ceiling=ceiling)
    hz = pitch.selected_array["frequency"]
    voiced = hz > 0
    return pitch.xs()[voiced], hz[voiced]


def _drop_octave_jumps(st: np.ndarray) -> np.ndarray:
    """Mask of frames to keep: those near the median of their neighbours."""
    keep = np.ones(len(st), dtype=bool)
    for i in range(len(st)):
        lo, hi = max(0, i - NEIGHBOURS), min(len(st), i + NEIGHBOURS + 1)
        local = np.median(np.delete(st[lo:hi], i - lo)) if hi - lo > 1 else st[i]
        keep[i] = abs(st[i] - local) < OCTAVE_JUMP_ST
    return keep


def pitch_track(wav: Path, glide: bool = False) -> PitchTrack:
    """`glide`: a sung siren, not speech (see GLIDE_CEILING_HZ)."""
    sound = parselmouth.Sound(str(wav))
    first_ceiling = GLIDE_CEILING_HZ if glide else FIRST_PASS_CEILING_HZ
    times, hz = _f0(sound, FIRST_PASS_FLOOR_HZ, first_ceiling)
    if len(hz) >= 2:
        floor = FLOOR_FACTOR * float(np.percentile(hz, FLOOR_PERCENTILE))
        ceiling = CEILING_FACTOR * float(np.percentile(hz, CEILING_PERCENTILE))
        # Praat needs floor < ceiling and a floor that isn't absurdly low or high.
        floor = min(max(floor, 50.0), first_ceiling)
        if ceiling > floor * 1.5:
            times, hz = _f0(sound, floor, ceiling)
    if not len(hz):
        return PitchTrack(np.array([]), np.array([]), None)

    median = float(np.median(hz))
    st = 12 * np.log2(hz / median)
    keep = _drop_octave_jumps(st)
    if not glide:
        keep &= st > -CREAK_BELOW_ST
    times, hz = times[keep], hz[keep]
    # Re-centre on the median of the frames we kept.
    median = float(np.median(hz)) if len(hz) else median
    return PitchTrack(times, 12 * np.log2(hz / median), median)


def score_for(spread: float) -> int:
    for low, score in BANDS:
        if spread >= low:
            return score
    return 0


def melody(wav: Path, track: PitchTrack | None = None) -> dict:
    """{"score", "spread", "median_hz", "voiced_s", "note", "track"} or score None.

    `track` lets the pipeline compute the pitch once and share it with Tonality."""
    track = track if track is not None else pitch_track(wav)
    duration = parselmouth.Sound(str(wav)).duration
    base = {"voiced_s": round(track.voiced_s, 1), "track": track.line(duration)}
    if track.voiced_s < MIN_VOICED_S:
        return {"score": None, "status": "too little voiced speech", **base}
    spread = track.spread()
    return {
        "score": score_for(spread),
        "spread": round(spread, 2),
        "median_hz": round(track.median_hz, 1),
        "note": "possibly sing-song" if spread > SING_SONG_ST else None,
        **base,
    }
