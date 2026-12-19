// Emotion range report (#70): the saved session result, shaped for the screen. Pure functions.

export const PASS_RANGE = 6; // T5-emotion-range check_params.pass_range
export const RANGE_MAX = 10;

export type Expected = { dir: "up" | "down" | "same"; size: number; key?: boolean };
export type Profile = Record<string, Expected>;

export type EmotionResult = {
  id: string;
  label: string;
  score: number;
  llm: number;
  measured: number | null;
  reason: string;
  try: string;
  deltas: Record<string, number | null>;
  profile_features: Record<string, number | null>; // 0 to 1: did it move the expected way
};

export type SessionResult = {
  emotions: EmotionResult[];
  distinctness: { score: number | null; closest: { a: string; b: string; distance: number } | null };
};

export type SessionRow = {
  id: string;
  status: "recording" | "scoring" | "done" | "failed";
  range_score: number | null;
  distinctness: number | null;
  result: SessionResult | null;
  error: string | null;
  emotions: string[];
  created_at: string;
};

// Plain names and units, in the order a listener notices them.
const FEATURES: Record<string, { name: string; unit: "st" | "dB" | "%" }> = {
  pitch_mean_st: { name: "Pitch", unit: "st" },
  energy_db: { name: "Loudness", unit: "dB" },
  rate_pct: { name: "Pace", unit: "%" },
  end_contour_st: { name: "Endings", unit: "st" },
  pitch_range_st: { name: "Pitch range", unit: "st" },
  pitch_sd_st: { name: "Pitch movement", unit: "st" },
  pause_pct: { name: "Pauses", unit: "%" },
  dynamic_range_db: { name: "Loudness range", unit: "dB" },
  spectral_tilt_db: { name: "Brightness", unit: "dB" },
  hnr_db: { name: "Clarity", unit: "dB" },
};

export type KeyNumber = { key: string; name: string; text: string; expected: string; hit: boolean | null };

/** "+2.1 st", "-6 dB", "+18%". */
export function formatDelta(value: number, unit: "st" | "dB" | "%"): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  const abs = Math.abs(value);
  return unit === "%" ? `${sign}${Math.round(abs)}%` : `${sign}${abs.toFixed(1)} ${unit}`;
}

const WANT = { up: "should go up", down: "should go down", same: "should stay about the same" } as const;

/** The emotion's key changes (3 in the seed), measured against the neutral take. */
export function keyNumbers(e: EmotionResult, profile: Profile | undefined): KeyNumber[] {
  if (!profile) return [];
  return Object.keys(FEATURES)
    .filter((k) => profile[k]?.key)
    .map((k) => {
      const v = e.deltas[k];
      const m = e.profile_features?.[k];
      return {
        key: k,
        name: FEATURES[k].name,
        text: v == null ? "not measured" : formatDelta(v, FEATURES[k].unit),
        expected: WANT[profile[k].dir],
        hit: m == null ? null : m >= 0.5,
      };
    });
}

export function passed(range: number | null): boolean | null {
  return range == null ? null : range >= PASS_RANGE;
}

/** The pair that sounded most alike, in words. */
export function closestLine(r: SessionResult | null): string | null {
  const c = r?.distinctness.closest;
  if (!c) return null;
  const name = (id: string) => r?.emotions.find((e) => e.id === id)?.label ?? id;
  return `${name(c.a)} and ${name(c.b)} sounded the most alike.`;
}

/** The newest take per emotion ("neutral" included): a redo replaces the one before. Ordered by
 *  when it was recorded, as the service does, since a slow earlier take can be measured after its redo. */
export type TakeRow = { recording_id: string; emotion: string; created_at: string; recordings?: { created_at: string } | { created_at: string }[] | null };
export function latestTakes(takes: TakeRow[]): Record<string, string> {
  const at = (t: TakeRow) => (Array.isArray(t.recordings) ? t.recordings[0] : t.recordings)?.created_at ?? t.created_at;
  const out: Record<string, string> = {};
  for (const t of [...takes].sort((a, b) => at(a).localeCompare(at(b)))) out[t.emotion] = t.recording_id;
  return out;
}
