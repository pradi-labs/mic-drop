// Pitch line: how the voice moved around its usual pitch (design: "Pitch line", DESIGN.md).
// Reusable on purpose: the scorecard draws a saved take, exercises and live feedback will
// feed the same component. No hooks, so it renders on the server too.
//
// `track` is analyses.pitch_track: semitones from the speaker's median every 20 ms, null where
// nobody was speaking (gaps break the line). The vertical scale is FIXED (±RANGE_ST fills the
// height) so a flat voice looks flat and a lively one looks lively; it never auto-zooms.

const WIDTH = 316;
const RANGE_ST = 8;
const BUCKETS = 120;

type Tone = "coral" | "ink" | "up";
const STROKE: Record<Tone, string> = {
  coral: "var(--color-coral)",
  ink: "var(--color-ink)",
  up: "var(--color-up)",
};

export function PitchLine({
  track,
  tone = "coral",
  height = 44,
  label,
  zones = false,
}: {
  track: (number | null)[];
  tone?: Tone;
  height?: number;
  label: string;
  /** Green target bands at the top and bottom (an exercise's goal, Exercise-Recording). */
  zones?: boolean;
}) {
  const d = pitchPath(track, WIDTH, height);
  const mid = height / 2;
  const band = height * 0.3;
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none" role="img" aria-label={label}>
      {zones && (
        <>
          <rect x="0" y="0" width={WIDTH} height={band} fill="var(--color-up-tint)" />
          <rect x="0" y={height - band} width={WIDTH} height={band} fill="var(--color-up-tint)" />
        </>
      )}
      <line x1="0" y1={mid} x2={WIDTH} y2={mid} stroke="var(--color-line-strong)" strokeWidth="1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      {d && (
        <path d={d} fill="none" stroke={STROKE[tone]} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}

// Average the track into BUCKETS points (a bucket with no voiced frame is a gap), smooth
// lightly, and draw each voiced run as its own sub-path. Exported for tests.
export function pitchPath(track: (number | null)[], width: number, height: number): string {
  const n = track.length;
  if (n === 0) return "";
  const buckets = Math.min(BUCKETS, n);
  const means: (number | null)[] = [];
  for (let b = 0; b < buckets; b++) {
    const from = Math.floor((b * n) / buckets);
    const to = Math.max(from + 1, Math.floor(((b + 1) * n) / buckets));
    let sum = 0;
    let count = 0;
    for (let i = from; i < to; i++) {
      const v = track[i];
      if (v != null && Number.isFinite(v)) {
        sum += v;
        count++;
      }
    }
    means.push(count ? sum / count : null);
  }

  const smooth = means.map((v, i) => {
    if (v == null) return null;
    const near = [means[i - 1], v, means[i + 1]].filter((x): x is number => x != null);
    return near.reduce((a, x) => a + x, 0) / near.length;
  });

  const mid = height / 2;
  const scale = (mid - 2) / RANGE_ST;
  const step = buckets > 1 ? width / (buckets - 1) : 0;
  let d = "";
  let pen = false;
  smooth.forEach((v, i) => {
    if (v == null) {
      pen = false;
      return;
    }
    const clamped = Math.max(-RANGE_ST, Math.min(RANGE_ST, v));
    const x = (i * step).toFixed(1);
    const y = (mid - clamped * scale).toFixed(1);
    d += `${pen ? "L" : "M"}${x} ${y} `;
    pen = true;
  });
  return d.trim();
}
