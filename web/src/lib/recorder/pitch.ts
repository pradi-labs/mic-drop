// Live pitch for the Siren's pitch line: a plain autocorrelation over one analyser frame.
// Good enough to draw a glide; the real measure is still the server's check.

const MIN_HZ = 70;
const MAX_HZ = 1000;
const MIN_RMS = 0.01; // quieter than this is silence, not a note
const MIN_CLARITY = 0.6; // weaker periodicity than this is noise or breath

/** The frame's pitch in Hz, or null when it isn't a clear note. */
export function pitchOf(buf: Float32Array, sampleRate: number): number | null {
  const n = Math.min(buf.length, 2048);
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  if (Math.sqrt(rms / n) < MIN_RMS) return null;

  const minLag = Math.floor(sampleRate / MAX_HZ);
  const maxLag = Math.min(Math.floor(sampleRate / MIN_HZ), n >> 1);
  const win = n - maxLag;
  let energy = 0;
  for (let i = 0; i < win; i++) energy += buf[i] * buf[i];
  if (!energy) return null;

  let best = -1;
  let bestLag = 0;
  const corr = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let s = 0;
    for (let i = 0; i < win; i++) s += buf[i] * buf[i + lag];
    corr[lag] = s / energy;
  }
  // The first strong peak, not the highest: the highest is often an octave below.
  const top = Math.max(...corr.subarray(minLag, maxLag + 1));
  for (let lag = minLag + 1; lag <= maxLag; lag++) {
    if (corr[lag] > corr[lag - 1] && corr[lag] >= corr[lag + 1] && corr[lag] >= 0.9 * top) {
      best = corr[lag];
      bestLag = lag;
      break;
    }
  }
  if (best < MIN_CLARITY || !bestLag) return null;
  // Parabolic interpolation around the peak for a smoother line.
  const a = corr[bestLag - 1];
  const b = corr[bestLag];
  const c = corr[bestLag + 1];
  const shift = (a - c) / (2 * (a - 2 * b + c)) || 0;
  return sampleRate / (bestLag + shift);
}

/** Semitones above 55 Hz (A1): a scale where a glide reads the same at any voice's range. */
export function semitones(hz: number): number {
  return 12 * Math.log2(hz / 55);
}
