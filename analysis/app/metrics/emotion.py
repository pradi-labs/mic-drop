"""Emotion range (#70): what one take of the drill sounds like, and how it differs from the flat take.

The speaker reads the same 2 or 3 neutral sentences in a flat voice, then in 3 emotions. Nothing
here is a score: `features()` measures one take, `deltas()` compares an emotion take with the
neutral one, `profile_match()` checks those changes against an emotion's reference profile (from
supabase/seed/emotions.json), and `distinctness()` measures how differently the 3 emotions moved
the voice. The judge (PR 3) turns these into scores.

No transcript: we know the text, so syllables come from the seed, and sentence ends come from
the longest pauses in the take. Every feature is a flat named number (or None when it couldn't be
measured), so takes can be compared, stored as jsonb, and labelled later for calibration.
All constants are rough estimates, to be tuned on recorded clips (`python -m app.cli emotion`).
"""

from pathlib import Path

import numpy as np
import parselmouth
from parselmouth.praat import call

from app.metrics.melody import PitchTrack, pitch_track
from app.metrics.silence import FRAME_S, read_wav, separable, silent_runs
from app.metrics.volume import Loudness, _power_mean_db, loudness

FEATURES_VERSION = 1

PAUSE_MIN_S = 0.25  # same shortest pause as Pause and Volume
# Loudest moments (95th percentile of 10 ms frames) below this: nobody spoke.
SILENT_DBFS = -60.0
MIN_VOICED_S = 2.0  # less voiced speech than this and the pitch numbers mean nothing
STRESS_RISE_DB = 3.0  # a stress peak stands this far above the speech around it
STRESS_GAP_S = 0.15  # peaks closer than this are one syllable
STRESS_SMOOTH_S = 0.05
TILT_SPLIT_HZ = 1000  # spectral tilt: 1 to 4 kHz level minus 0 to 1 kHz level
TILT_TOP_HZ = 4000
N_MFCC = 12

# The changes from the neutral take that the reference profiles describe, and each one's
# "typical size": a change this big is clearly audible. distinctness() measures in these units.
SCALES = {
    "pitch_mean_st": 2.0,
    "pitch_sd_st": 1.0,
    "pitch_range_st": 3.0,
    "end_contour_st": 2.0,
    "energy_db": 3.0,
    "dynamic_range_db": 3.0,
    "rate_pct": 15.0,
    "pause_pct": 25.0,
    "hnr_db": 1.5,
    "spectral_tilt_db": 3.0,
}
DELTA_KEYS = list(SCALES)
# pause_pct divides by the neutral take's pause time, never less than this, so a flat take with
# almost no pauses doesn't turn one extra breath into +500%.
PAUSE_FLOOR_S = 0.5
# distinctness: an average gap between two emotions of this many typical sizes reads as 10.
DISTINCT_FULL = 1.5
KEY_WEIGHT = 2.0  # profile_match: a profile's key features count double


def _r(x: float | None, nd: int = 2) -> float | None:
    return None if x is None or not np.isfinite(x) else round(float(x), nd)


def speech_span(loud: Loudness) -> tuple[float, float] | None:
    """First to last moment of speech, in seconds: leading and trailing silence don't count."""
    if not loud.db.size or float(np.percentile(loud.db, 95)) < SILENT_DBFS:
        return None
    if not separable(loud.db):  # noisy room or nonstop speech: all of it counts
        return 0.0, loud.db.size * FRAME_S
    on = np.flatnonzero(loud.db >= loud.threshold)
    if not on.size:
        return None
    return on[0] * FRAME_S, (on[-1] + 1) * FRAME_S


def pauses_within(loud: Loudness, span: tuple[float, float]) -> list[tuple[float, float]] | None:
    """Silences of PAUSE_MIN_S or longer between the first and last word. None when silence
    can't be told from speech (see silence.separable)."""
    if not separable(loud.db):
        return None
    a, b = span
    return [(s, e) for s, e in silent_runs(loud.db, loud.threshold, PAUSE_MIN_S) if s > a and e < b]


def sentence_spans(
    span: tuple[float, float], pauses: list[tuple[float, float]], n: int
) -> list[tuple[float, float]]:
    """Split the speech into n sentences at its n - 1 longest pauses. Fewer pauses, fewer spans."""
    cuts = sorted(sorted(pauses, key=lambda p: p[1] - p[0], reverse=True)[: max(0, n - 1)])
    out, start = [], span[0]
    for s, e in cuts:
        out.append((start, s))
        start = e
    out.append((start, span[1]))
    return out


def _pitch_bounds(track: PitchTrack) -> tuple[float, float]:
    """Praat floor and ceiling around this speaker, for jitter, shimmer and HNR."""
    med = track.median_hz or 150.0
    return max(50.0, med / 2), min(800.0, med * 2.5)


def _slope(track: PitchTrack) -> float | None:
    if len(track.times) < 10 or np.ptp(track.times) <= 0:
        return None
    return float(np.polyfit(track.times, track.semitones, 1)[0])


def stress_peaks(loud: Loudness, span: tuple[float, float]) -> int:
    """Syllables noticeably louder than the speech around them (peaks in smoothed loudness)."""
    a, b = int(span[0] / FRAME_S), int(span[1] / FRAME_S)
    db = loud.db[a:b]
    if db.size < 10:
        return 0
    k = max(1, int(STRESS_SMOOTH_S / FRAME_S))
    smooth = np.convolve(db, np.ones(k) / k, mode="same")
    around = np.convolve(smooth, np.ones(50) / 50, mode="same")  # the half second around it
    gap = int(STRESS_GAP_S / FRAME_S)
    peaks, last = 0, -gap
    for i in range(1, len(smooth) - 1):
        is_peak = smooth[i] >= smooth[i - 1] and smooth[i] > smooth[i + 1]
        if (
            is_peak
            and smooth[i] >= loud.threshold
            and smooth[i] - around[i] >= STRESS_RISE_DB
            and i - last >= gap
        ):
            peaks, last = peaks + 1, i
    return peaks


def voice_quality(sound: parselmouth.Sound, track: PitchTrack) -> dict:
    """Jitter, shimmer and HNR (Praat), F1 and F2 at voiced moments, and MFCC means."""
    out: dict = {}
    if track.voiced_s < MIN_VOICED_S:
        return out
    floor, ceiling = _pitch_bounds(track)
    try:
        pp = call(sound, "To PointProcess (periodic, cc)", floor, ceiling)
        out["jitter_pct"] = _r(100 * call(pp, "Get jitter (local)", 0, 0, 0.0001, 0.02, 1.3), 3)
        out["shimmer_pct"] = _r(
            100 * call([sound, pp], "Get shimmer (local)", 0, 0, 0.0001, 0.02, 1.3, 1.6), 3
        )
    except parselmouth.PraatError:
        pass
    try:
        harm = call(sound, "To Harmonicity (cc)", 0.01, floor, 0.1, 1.0)
        out["hnr_db"] = _r(call(harm, "Get mean", 0, 0), 2)
    except parselmouth.PraatError:
        pass
    formant = sound.to_formant_burg(max_number_of_formants=5, maximum_formant=5500)
    times = track.times[:: max(1, len(track.times) // 300)]  # at most ~300 voiced moments
    for n in (1, 2):
        vals = np.array([formant.get_value_at_time(n, float(t)) for t in times])
        vals = vals[np.isfinite(vals)]
        out[f"f{n}_hz"] = _r(np.median(vals), 0) if vals.size else None
    mfcc = sound.to_mfcc(number_of_coefficients=N_MFCC).to_array()  # c0..c12 by frame
    for i in range(1, N_MFCC + 1):
        out[f"mfcc_{i}"] = _r(np.mean(mfcc[i]), 3)
    return out


def spectrum(samples: np.ndarray, rate: int, loud: Loudness) -> dict:
    """Spectral tilt and centroid over the speech frames (numpy FFT, 10 ms frames, Hann window)."""
    n = int(rate * FRAME_S)
    frames = min(len(samples) // n, loud.db.size)
    speech = np.flatnonzero(loud.db[:frames] >= loud.threshold)
    if not speech.size:
        return {"spectral_tilt_db": None, "spectral_centroid_hz": None}
    nfft = 512
    win = np.hanning(n)
    power = np.zeros(nfft // 2 + 1)
    for i in speech:
        power += np.abs(np.fft.rfft(samples[i * n : (i + 1) * n] * win, nfft)) ** 2
    freqs = np.fft.rfftfreq(nfft, 1 / rate)
    low = power[(freqs >= 50) & (freqs < TILT_SPLIT_HZ)].sum()
    high = power[(freqs >= TILT_SPLIT_HZ) & (freqs < TILT_TOP_HZ)].sum()
    tilt = 10 * np.log10(high / low) if low > 0 and high > 0 else None
    band = (freqs >= 50) & (freqs < rate / 2)
    centroid = (freqs[band] * power[band]).sum() / power[band].sum() if power[band].sum() else None
    return {"spectral_tilt_db": _r(tilt, 2), "spectral_centroid_hz": _r(centroid, 0)}


def features(wav: Path, sentences: int = 3, syllables: int | None = None) -> dict:
    """Everything one take of the drill measures. `syllables` is the script's count (from
    emotion_sentences), for the speaking rate; without it the rates are None."""
    loud, samples = loudness(wav)
    _, rate = read_wav(wav)
    track = pitch_track(wav)
    sound = parselmouth.Sound(str(wav))
    span = speech_span(loud)
    f: dict = {"features_version": FEATURES_VERSION, "duration_s": _r(sound.duration, 2)}
    f["voiced_s"] = _r(track.voiced_s, 2)

    # Pitch.
    enough = track.voiced_s >= MIN_VOICED_S
    f["pitch_median_hz"] = _r(track.median_hz, 1) if enough else None
    f["pitch_sd_st"] = _r(track.spread(), 2) if enough else None
    f["pitch_range_st"] = _r(track.percentile(90) - track.percentile(10), 2) if enough else None
    f["pitch_slope_st_per_s"] = _r(_slope(track), 3) if enough else None

    # Timing, pauses and sentence ends.
    if span is None:
        return {**f, "speech_s": 0.0}
    found = pauses_within(loud, span)
    pauses = found or []
    f["speech_s"] = _r(span[1] - span[0], 2)
    f["pause_count"] = len(pauses) if found is not None else None
    f["pause_s"] = _r(sum(e - s for s, e in pauses), 2) if found is not None else None
    spoken = (span[1] - span[0]) - (f["pause_s"] or 0.0)
    f["rate_sps"] = _r(syllables / (span[1] - span[0]), 2) if syllables else None
    f["articulation_sps"] = _r(syllables / spoken, 2) if syllables and spoken > 0 else None
    spans = sentence_spans(span, pauses, sentences)
    f["sentences_found"] = len(spans)
    ends = [track.end_direction(a, b)["change_st"] for a, b in spans] if enough else []
    ends = [e for e in ends if e is not None]
    f["end_contour_st"] = _r(np.mean(ends), 2) if ends else None
    f["end_contour_min_st"] = _r(min(ends), 2) if ends else None
    f["end_contour_max_st"] = _r(max(ends), 2) if ends else None

    # Energy, on speech frames only.
    a, b = int(span[0] / FRAME_S), int(np.ceil(span[1] / FRAME_S))
    db = loud.db[a:b]
    voiced = db[db >= loud.threshold]
    f["energy_db"] = _r(_power_mean_db(voiced), 2) if voiced.size else None
    f["dynamic_range_db"] = (
        _r(np.percentile(voiced, 95) - np.percentile(voiced, 10), 2) if voiced.size else None
    )
    peaks = stress_peaks(loud, span)
    f["stress_peaks_per_s"] = _r(peaks / (span[1] - span[0]), 2)

    f.update(spectrum(samples, rate, loud))
    f.update(voice_quality(sound, track))
    return f


def deltas(neutral: dict, take: dict) -> dict:
    """How an emotion take moved each profile feature from the neutral take (None: unmeasured)."""

    def diff(k: str) -> float | None:
        x, y = take.get(k), neutral.get(k)
        return None if x is None or y is None else _r(x - y, 2)

    def pct(k: str, floor: float = 0.0) -> float | None:
        x, y = take.get(k), neutral.get(k)
        if x is None or y is None:
            return None
        base = max(y, floor)
        return _r(100 * (x - y) / base, 1) if base > 0 else None

    hz, base_hz = take.get("pitch_median_hz"), neutral.get("pitch_median_hz")
    return {
        "pitch_mean_st": _r(12 * np.log2(hz / base_hz), 2) if hz and base_hz else None,
        "pitch_sd_st": diff("pitch_sd_st"),
        "pitch_range_st": diff("pitch_range_st"),
        "end_contour_st": diff("end_contour_st"),
        "energy_db": diff("energy_db"),
        "dynamic_range_db": diff("dynamic_range_db"),
        "rate_pct": pct("rate_sps"),
        "pause_pct": pct("pause_s", PAUSE_FLOOR_S),
        "hnr_db": diff("hnr_db"),
        "spectral_tilt_db": diff("spectral_tilt_db"),
    }


def feature_match(delta: float | None, expected: dict) -> float | None:
    """0 to 1: did this feature move the way the profile expects, by about the expected size?

    "up" or "down": full credit at the expected size in that direction, partial below it, none
    the wrong way. "same": full credit within its size, falling to none at twice that.
    """
    if delta is None:
        return None
    size = float(expected["size"])
    if expected["dir"] == "same":
        return _r(float(np.clip(2 - abs(delta) / size, 0, 1)), 3)
    sign = 1 if expected["dir"] == "up" else -1
    return _r(float(np.clip(sign * delta / size, 0, 1)), 3)


def profile_match(d: dict, profile: dict) -> dict:
    """How well a take's changes match an emotion's reference profile: {"match", "features"}.
    "match" is the weighted mean of the features that could be measured (key features x2)."""
    per = {k: feature_match(d.get(k), profile[k]) for k in profile}
    weights = {k: KEY_WEIGHT if profile[k].get("key") else 1.0 for k in profile}
    got = [k for k, v in per.items() if v is not None]
    total = sum(weights[k] for k in got)
    match = sum(per[k] * weights[k] for k in got) / total if total else None
    return {"match": _r(match, 3), "features": per}


def _scaled(d: dict) -> dict:
    return {k: d[k] / SCALES[k] for k in DELTA_KEYS if d.get(k) is not None}


def movement(d: dict) -> float | None:
    """How far a take moved from the neutral one overall: root mean square of its changes in
    typical sizes. None when nothing could be measured."""
    v = list(_scaled(d).values())
    return _r(float(np.sqrt(np.mean(np.square(v)))), 3) if v else None


def distinctness(by_emotion: dict[str, dict]) -> dict:
    """How differently the emotions moved the voice, from their deltas vs neutral.

    Each change is measured in typical sizes (SCALES), and two emotions' distance is the root
    mean square of their differences over the features both have. "score" is the mean distance
    over all pairs, 0 to 10 (DISTINCT_FULL reads as 10); "closest" names the pair that sounded
    most alike, for the report.
    """
    names = list(by_emotion)
    scaled = {n: _scaled(by_emotion[n]) for n in names}
    pairs = []
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            common = [k for k in scaled[a] if k in scaled[b]]
            if not common:
                continue
            gap = np.sqrt(np.mean([(scaled[a][k] - scaled[b][k]) ** 2 for k in common]))
            pairs.append({"a": a, "b": b, "distance": _r(gap, 3)})
    if not pairs:
        return {"score": None, "mean_distance": None, "pairs": [], "closest": None}
    mean = float(np.mean([p["distance"] for p in pairs]))
    score = int(np.clip(round(10 * mean / DISTINCT_FULL), 0, 10))
    closest = min(pairs, key=lambda p: p["distance"])
    return {"score": score, "mean_distance": _r(mean, 3), "pairs": pairs, "closest": closest}
