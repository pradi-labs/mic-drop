// The twister's three rounds (#136). The check scores the whole take; these are only for the screen.

export const ROUNDS = ["Slow", "Normal", "Fast"] as const;

/**
 * Words a minute in each round, timed by the "next round" taps. Null when a tap is missing or a
 * round is too short to be one: then the result shows no round paces at all.
 */
export function roundPaces(text: string, taps: number[], durationS: number): number[] | null {
  if (taps.length !== ROUNDS.length - 1) return null;
  const words = text.split(/\s+/).filter(Boolean).length;
  const ends = [...taps, durationS];
  const paces = ends.map((end, i) => {
    const s = end - (ends[i - 1] ?? 0);
    return s > 0 ? Math.round((words * 60) / s) : Infinity;
  });
  return paces.every((p) => p <= 400) ? paces : null;
}
