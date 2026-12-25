// The Siren's rings (#136): five rings to glide through, low and high in turn. Only the picture:
// a pass is still the server's check of your range, so the board shows that range too.

/** Each ring's height, in semitones above your lowest note so far. */
export const RINGS = [3, 10, 4, 11, 5.5];
const NEAR = 1.5; // this close to the ring's middle is through it
const STEADY = 5; // the lowest note is a median of this many samples, so one bad reading can't set it

export type Caught = { at: number; pitch: number }; // sample index, and the ring's own pitch
export type RingsState = { base: number | null; caught: Caught[]; range: number | null };

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

/** `pitches`: semitones, one per sample, null when there's no clear note. */
export function playRings(pitches: (number | null)[]): RingsState {
  const voiced: number[] = [];
  const caught: Caught[] = [];
  let base: number | null = null;
  pitches.forEach((p, at) => {
    if (p == null) return;
    voiced.push(p);
    if (voiced.length < STEADY) return;
    const low = median(voiced.slice(-STEADY));
    if (base == null || low < base) base = low;
    const ring = RINGS[caught.length];
    if (ring != null && Math.abs(p - base - ring) <= NEAR) caught.push({ at, pitch: base + ring });
  });
  return { base, caught, range: rangeOf(voiced) };
}

/** As the check measures it: the 90th percentile of your pitch minus the 10th. */
function rangeOf(voiced: number[]): number | null {
  if (voiced.length < 14) return null; // about a second of voice
  const s = [...voiced].sort((a, b) => a - b);
  const at = (q: number) => {
    const i = q * (s.length - 1);
    const lo = Math.floor(i);
    return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
  };
  return at(0.9) - at(0.1);
}
