// The scorecard's data: the `scores` and `analyses` rows that analysis saves (#22), turned into
// what the screen shows. Pure functions only, so the screen and the dev preview share them.
// Spec: docs/plan.md 1.4 and 1.6, docs/ui-spec.md → Scorecard, design/DESIGN.md.

export const METRICS = ["rate", "pause", "melody", "volume", "tonality"] as const;
export type Metric = (typeof METRICS)[number];

// Scores are whole numbers from 0 to 10 since #57 (plan 1.4): a 10 is near-perfect only.
export const SCORE_MAX = 10;

// Plan 1.4 "Picking the weakest metric": on a tie, measured metrics first, in this order.
export const TIE_ORDER: Metric[] = ["pause", "rate", "melody", "volume", "tonality"];

export type ScoreRow = {
  id: string;
  metric: Metric;
  score: number | null;
  value: number | null;
  basis: "measured" | "judgement";
  detail: Record<string, unknown> | null;
  user_agrees: boolean | null;
};

export type Features = {
  weakest?: string | null;
  too_short?: boolean;
  checks?: string[];
  speaking_s?: number;
  [key: string]: unknown;
};

export const LABEL: Record<Metric, string> = {
  rate: "Rate of speech",
  pause: "Pause",
  melody: "Melody",
  volume: "Volume",
  tonality: "Tonality",
};

// The five exercises the app offers, one per metric (#40; tonality became Emotion range in #70).
// Since #59 Stage and the scorecard read the `in_app` exercises from the database
// (lib/exercise/inApp.ts); these are the fallback until #58 adds that column, and the dev
// previews use them.
export const FIX: Record<Metric, { id: string; name: string; seconds: number }> = {
  rate: { id: "R5-rush-and-land", name: "Rush and Land", seconds: 300 },
  pause: { id: "P1-swap-the-um", name: "Swap the um", seconds: 90 },
  melody: { id: "M1-siren", name: "Siren", seconds: 180 },
  volume: { id: "V2-land-the-last-word", name: "Land the last word", seconds: 120 },
  tonality: { id: "T5-emotion-range", name: "Emotion range", seconds: 90 },
};

// The playful line on the weakest card. The number always sits next to it (ui-spec, copy tone).
export const WEAKEST_LINE: Record<Metric, string> = {
  rate: "Find your cruising speed.",
  pause: "Let the silence do the work.",
  melody: "Flat as a Monday. Siren time.",
  volume: "Land your endings.",
  tonality: "Make the voice match the words.",
};

function trim(n: number, digits = 1): string {
  return Number(n.toFixed(digits)).toString();
}

// The measured value in plain words, split so the weakest card can show the number big.
export function valueParts(metric: Metric, value: number | null): { number: string; unit: string } | null {
  if (value == null || metric === "tonality") return null;
  switch (metric) {
    case "rate":
      return { number: String(Math.round(value)), unit: "words/min" };
    case "pause":
      return { number: trim(value), unit: value === 1 ? "filler a minute" : "fillers a minute" };
    case "melody":
      return { number: trim(value), unit: "semitones of variation" };
    case "volume":
      return { number: trim(value), unit: "dB drop at your endings" };
  }
}

export function valueText(metric: Metric, value: number | null): string | null {
  const p = valueParts(metric, value);
  if (!p) return null;
  // Volume reads better with the words first: "endings drop 2.5 dB".
  return metric === "volume" ? `endings drop ${p.number} dB` : `${p.number} ${p.unit}`;
}

// Why a metric has no score, in the user's words. `status` comes from the analysis.
export function unscoredReason(row: ScoreRow | undefined): string {
  const status = String(row?.detail?.status ?? "").toLowerCase();
  if (row?.metric === "tonality" && (!status || status.includes("tomorrow") || status.includes("quota"))) {
    return "Back tomorrow. The listening quota ran out today.";
  }
  if (row?.metric === "tonality") {
    // Tonality's statuses (#23). "not switched on" is no Groq key: same as not built yet.
    if (status.includes("too few sentences")) return "Couldn’t judge: too few full sentences";
    if (status.includes("couldn't judge") || status.includes("couldn’t judge") || status === "failed") {
      return "Couldn’t judge this one. It’s back on your next take.";
    }
    if (status.includes("switched on")) return "Coming soon";
  }
  if (status.includes("noisy")) return "Couldn’t measure: too noisy in the room";
  if (status.includes("voiced") || status.includes("few phrases")) {
    return "Couldn’t measure: not enough clear speech";
  }
  if (status.includes("not built")) return "Coming soon";
  if (!row) return "Not scored on this take";
  return "Couldn’t measure this one";
}

// Tonality's reasons (#23): detail.reasons[] = {quote, why}, where quote is the speaker's own
// words and why is what the voice did there; detail.try is one thing to try next time.
export type Reason = { quote: string | null; why: string };

export function reasons(detail: Record<string, unknown> | null): Reason[] {
  const list = detail?.reasons;
  if (!Array.isArray(list)) return [];
  const out: Reason[] = [];
  for (const r of list as unknown[]) {
    if (typeof r === "string" && r.trim()) out.push({ quote: null, why: r.trim() });
    else if (r && typeof r === "object") {
      const o = r as Record<string, unknown>;
      const why = o.why ?? o.text ?? o.reason;
      const quote = typeof o.quote === "string" && o.quote.trim() ? o.quote.trim() : null;
      if (typeof why === "string" && why.trim()) out.push({ quote, why: why.trim() });
      else if (quote) out.push({ quote: null, why: quote });
    }
  }
  return out;
}

export function tryNext(detail: Record<string, unknown> | null): string | null {
  const t = detail?.try;
  return typeof t === "string" && t.trim() ? t.trim() : null;
}

// Overall = average of the scored metrics, skipping the ones with no score.
export function overall(rows: ScoreRow[]): number | null {
  const scored = rows.filter((r) => r.score != null).map((r) => r.score as number);
  if (scored.length === 0) return null;
  return Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10;
}

// The analysis picks the weakest (features.weakest). Fall back to the same rule if it didn't.
export function weakestMetric(rows: ScoreRow[], features: Features | null): Metric | null {
  const picked = features?.weakest;
  if (picked && (METRICS as readonly string[]).includes(picked)) {
    const row = rows.find((r) => r.metric === picked);
    if (row && row.score != null) return picked as Metric;
  }
  let best: ScoreRow | null = null;
  for (const m of TIE_ORDER) {
    const r = rows.find((x) => x.metric === m);
    if (r?.score == null) continue;
    if (!best || (r.score as number) < (best.score as number)) best = r;
  }
  return best?.metric ?? null;
}

// Recording checks from the analysis (not scored), as banner copy (ui-spec → Edge states).
export function checkBanners(features: Features | null): string[] {
  const out: string[] = [];
  for (const c of features?.checks ?? []) {
    if (c.includes("closer")) out.push("Too quiet: hold the phone closer.");
    else if (c.includes("too close")) out.push("Too loud: move the phone back a little.");
  }
  return out;
}

// A noisy room makes the measured scores shaky: say so and fade them (Scorecard-Noisy).
export function isNoisy(rows: ScoreRow[]): boolean {
  return rows.some((r) => String(r.detail?.status ?? "").includes("noisy"));
}

export type Fix = { id: string; name: string; seconds: number; instruction?: string };

/** The metric's exercise: the one the database offers, else the fallback above. */
export function fixFor(m: Metric, offered?: { id: string; title: string; duration_s: number; instruction: string }): Fix {
  return offered ? { id: offered.id, name: offered.title, seconds: offered.duration_s, instruction: offered.instruction } : FIX[m];
}
