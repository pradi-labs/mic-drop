// Dashboard v2 (design: Dash-Full, Dash-Early, Dash-Tapped): each metric's weekly average over
// the last 4 Monday-to-Sunday weeks. A week's points are every scored take's score for the
// metric (performances and the baseline) plus each exercise take's score for its own metric.
// Pure functions, so the page, the dev preview and checks share them.

import { addDays, localDate } from "@/lib/home/model";
import { METRICS, type Metric, SCORE_MAX, TIE_ORDER } from "@/lib/scorecard/model";
import { type ExerciseResult, exerciseScore, monday } from "@/lib/stage/model";
import { shortDate } from "./model";

export const WEEKS_SHOWN = 4;

export type ScoredTake = {
  id: string;
  kind: string; // "baseline", "performance", or "daily" (sets before #83)
  createdAt: string; // ISO
  scores: { metric: Metric; score: number | null; value: number | null }[];
};
export type ExerciseTake = { localDate: string; metric: Metric; result: ExerciseResult; passed?: boolean | null };

export type Week = { monday: string; label: string };
export type MetricCard = {
  metric: Metric;
  points: { label: string; value: number }[]; // weeks with data, oldest first
  current: number | null; // the newest week's average; by Performance, null when the latest couldn't score it
  currentIsThisWeek: boolean;
  change: number | null; // newest minus oldest weekly average (by Performance: latest minus the one before)
  latestValue: number | null; // the newest take's measured value
  // Built from Performances (#96): the points are Performances, not weekly averages.
  since?: string | null; // what `change` compares with: "last week", "30 Nov"
};
export type OverallWeek = { label: string; value: number | null; perf: { id: string; overall: number } | null };

const round1 = (v: number) => Math.round(v * 10) / 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** The last WEEKS_SHOWN Mondays up to this week, oldest first, from the week of the first take. */
export function weeksShown(today: string, firstDay: string | null): Week[] {
  const now = monday(today);
  const first = firstDay ? monday(firstDay) : now;
  const out: Week[] = [];
  for (let i = WEEKS_SHOWN - 1; i >= 0; i--) {
    const m = addDays(now, -7 * i);
    if (m >= first) out.push({ monday: m, label: shortDate(m) });
  }
  return out;
}

/** Every point per metric per week: each scored take, and each day's best exercise try. */
function pointsByWeek(takes: ScoredTake[], exercises: ExerciseTake[], tz: string | null | undefined) {
  const at = new Map<string, number[]>(); // `${monday}|${metric}`
  const add = (day: string, metric: Metric, v: number) => {
    const k = `${monday(day)}|${metric}`;
    at.set(k, [...(at.get(k) ?? []), v]);
  };
  for (const t of takes) {
    const day = localDate(tz, new Date(t.createdAt));
    for (const s of t.scores) if (s.score != null) add(day, s.metric, s.score);
  }
  // Exercises count once a day, by the day's best try, as on Stage: more practice never lowers it.
  const best = new Map<string, { day: string; metric: Metric; v: number }>();
  for (const e of exercises) {
    const v = exerciseScore(e.result, e.passed ?? null);
    const k = `${e.localDate}|${e.metric}`;
    if (v != null && v > (best.get(k)?.v ?? -1)) best.set(k, { day: e.localDate, metric: e.metric, v });
  }
  for (const { day, metric, v } of best.values()) add(day, metric, v);
  return at;
}

export function metricCards(
  takes: ScoredTake[],
  exercises: ExerciseTake[],
  weeks: Week[],
  today: string,
  tz: string | null | undefined,
): MetricCard[] {
  const at = pointsByWeek(takes, exercises, tz);
  const newestFirst = [...takes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return METRICS.map((metric) => {
    const points = weeks
      .map((w) => ({ w, avg: mean(at.get(`${w.monday}|${metric}`) ?? []) }))
      .filter((p): p is { w: Week; avg: number } => p.avg != null)
      .map((p) => ({ label: p.w.label, value: round1(p.avg), monday: p.w.monday }));
    const last = points.at(-1);
    return {
      metric,
      points: points.map(({ label, value }) => ({ label, value })),
      current: last?.value ?? null,
      currentIsThisWeek: last?.monday === monday(today),
      change: points.length >= 2 ? round1(last!.value - points[0].value) : null,
      latestValue: newestFirst.flatMap((t) => t.scores.filter((s) => s.metric === metric && s.value != null))[0]?.value ?? null,
    };
  });
}

export type Ordered = {
  strongest: MetricCard | null;
  focus: MetricCard | null;
  focusIsWeakest: boolean;
  rest: MetricCard[]; // low to high, then any the latest Performance couldn't score
};

/**
 * The focus card is this week's focus (else the lowest). Strongest is the highest of the others.
 * The rest go low to high. Cards with no points yet are left out.
 */
export function orderCards(cards: MetricCard[], focusMetric: Metric | null): Ordered {
  const scored = cards.filter((c) => c.current != null).sort((a, b) => a.current! - b.current!);
  if (!scored.length) return { strongest: null, focus: null, focusIsWeakest: false, rest: [] };
  const focus = scored.find((c) => c.metric === focusMetric) ?? scored[0];
  const others = scored.filter((c) => c !== focus);
  const strongest = others.length ? others[others.length - 1] : null;
  return {
    strongest,
    focus,
    focusIsWeakest: focus === scored[0],
    rest: others.filter((c) => c !== strongest),
  };
}

/** Per week: the average of the five metrics' weekly averages, and that week's Performance. */
export function overallWeeks(cards: MetricCard[], weeks: Week[], takes: ScoredTake[], tz: string | null | undefined): OverallWeek[] {
  return weeks.map((w) => {
    const vals = cards.map((c) => c.points.find((p) => p.label === w.label)?.value).filter((v): v is number => v != null);
    const sets = takes
      .filter((t) => t.kind !== "baseline" && monday(localDate(tz, new Date(t.createdAt))) === w.monday)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const perf = sets[0];
    const perfScores = perf?.scores.map((s) => s.score).filter((v): v is number => v != null) ?? [];
    return {
      label: w.label,
      value: vals.length ? round1(mean(vals)!) : null,
      perf: perf && perfScores.length ? { id: perf.id, overall: round1(mean(perfScores)!) } : null,
    };
  });
}

// ---------- Built around the latest Performance (#96) ----------

/** The Performances among these takes, oldest first, newest kept when a week has two. */
export function performancesOf(takes: ScoredTake[], tz: string | null | undefined): (ScoredTake & { day: string })[] {
  const byWeek = new Map<string, ScoredTake & { day: string }>();
  for (const t of [...takes].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (t.kind !== "performance" || !t.scores.some((s) => s.score != null)) continue;
    const day = localDate(tz, new Date(t.createdAt));
    byWeek.set(monday(day), { ...t, day });
  }
  return [...byWeek.values()];
}

/** "last week" when the one before was the week before, else its date. */
function sinceLabel(prevDay: string, day: string): string {
  return addDays(monday(day), -7) === monday(prevDay) ? "last week" : shortDate(prevDay);
}

/**
 * Each metric from the Performances: one point each, the latest as the headline. A metric the
 * latest one couldn't score has no headline: an older score there would read as the new one.
 */
export function performanceCards(perfs: (ScoredTake & { day: string })[]): MetricCard[] {
  const latest = perfs.at(-1);
  return METRICS.map((metric) => {
    const points = perfs.flatMap((p) => {
      const v = p.scores.find((s) => s.metric === metric)?.score;
      return v == null ? [] : [{ label: shortDate(p.day), value: round1(v), day: p.day }];
    });
    const scored = latest?.scores.find((s) => s.metric === metric)?.score != null;
    const last = scored ? points.at(-1) : undefined;
    const prev = points.at(-2);
    return {
      metric,
      points: points.map(({ label, value }) => ({ label, value })),
      current: last?.value ?? null,
      currentIsThisWeek: false,
      change: last && prev ? round1(last.value - prev.value) : null,
      since: last && prev ? sinceLabel(prev.day, last.day) : null,
      latestValue: latest?.scores.find((s) => s.metric === metric)?.value ?? null,
    };
  });
}

/**
 * Strongest (highest) first, then Weakest (lowest), then the rest low to high. Scores are whole
 * numbers, so ties for lowest are common: the focus wins a tie, else the order the analysis breaks
 * ties in. The focus stays until it scores 8 (#144), so it isn't always the lowest: then its own
 * card says so. Metrics the latest Performance couldn't score come last.
 */
export function orderByPerformance(cards: MetricCard[], focusMetric: Metric | null): Ordered {
  const scored = cards.filter((c) => c.current != null).sort((a, b) => a.current! - b.current!);
  if (!scored.length) return { strongest: null, focus: null, focusIsWeakest: false, rest: [] };
  const lowest = scored
    .filter((c) => c.current === scored[0].current)
    .sort((a, b) => TIE_ORDER.indexOf(a.metric) - TIE_ORDER.indexOf(b.metric));
  const weakest = lowest.find((c) => c.metric === focusMetric) ?? lowest[0];
  const others = scored.filter((c) => c !== weakest);
  const strongest = others.at(-1) ?? null;
  const notScored = cards.filter((c) => c.current == null);
  return { strongest, focus: weakest, focusIsWeakest: true, rest: [...others.slice(0, -1), ...notScored] };
}

/** Overall from each Performance (the mean of its scores), with its scorecard. */
export function overallPerformances(perfs: (ScoredTake & { day: string })[]): OverallWeek[] {
  return perfs.flatMap((p) => {
    const xs = p.scores.map((s) => s.score).filter((v): v is number => v != null);
    const overall = mean(xs);
    return overall == null ? [] : [{ label: shortDate(p.day), value: round1(overall), perf: { id: p.id, overall: round1(overall) } }];
  });
}

/** "up 0.8 since last week", "down 0.2 since 30 Nov", "same as last week". */
export function sinceText(change: number | null, since: string | null | undefined): string | null {
  if (change == null || !since) return null;
  if (change === 0) return `same as ${since}`;
  return `${change > 0 ? "up" : "down"} ${Math.abs(change)} since ${since}`;
}

const WORDS = ["", "One", "Two", "Three", "Four"];

/** The serif line under the Overall bars. */
export function overallLine(weeks: OverallWeek[]): string | null {
  const v = weeks.map((w) => w.value).filter((x): x is number => x != null);
  if (v.length < 2) return null;
  const rising = v.every((x, i) => i === 0 || x >= v[i - 1]) && v.at(-1)! > v[0];
  if (rising) return `${WORDS[v.length]} weeks, ${WORDS[v.length].toLowerCase()} steps up. The front row noticed.`;
  if (v.at(-1)! > v[0]) return "Up overall, with a wobble. Keep showing up.";
  if (v.at(-1)! === v[0]) return "Holding steady. Pick one thing and push it.";
  return "A dip this week. The next performance is yours.";
}

/** "up 0.9 in 4 weeks", "down 0.2 in 2 weeks", "steady over 3 weeks". */
export function changeText(change: number | null, weeks: number): string | null {
  if (change == null) return null;
  const span = `${weeks} weeks`;
  if (change === 0) return `steady over ${span}`;
  return `${change > 0 ? "up" : "down"} ${Math.abs(change)} in ${span}`;
}

/** "4 weeks · 23 takes · 3 performances" (left out before the first), or "Week 1 · 3 takes so far". */
export function summaryLine(weeksWithData: number, week: number, takes: number, performances: number): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  if (weeksWithData < 2) return `Week ${week} · ${n(takes, "take", "takes")} so far`;
  const perfs = performances ? ` · ${n(performances, "performance", "performances")}` : "";
  return `${weeksWithData} weeks · ${n(takes, "take", "takes")}${perfs}`;
}

// The serif lines on Strongest and Weakest (the number always sits beside them).
export const STRONG_LINE: Record<Metric, string> = {
  rate: "Your pace is pro. Leave it alone.",
  pause: "Your silences are doing the work.",
  melody: "Your voice goes places. Keep it moving.",
  volume: "Every ending lands. The back row hears it.",
  tonality: "Your voice matches your words.",
};
export const FOCUS_LINE: Record<Metric, string> = {
  rate: "Still finding your cruising speed.",
  pause: "The ums are still winning. Swap them.",
  melody: "Still a bit Monday. Siren on.",
  volume: "Endings still fade. Land them.",
  tonality: "Voice and words, not quite in step.",
};

export { SCORE_MAX };
