// Dashboard (#60, plan 2.1 and 2.2): progress worked out from rows. Pure functions, so the dev
// preview and the real page share them.

import { addDays, type FocusWeek, focusDay, localDate, WEEK_DAYS } from "@/lib/home/model";
import { METRICS, type Metric, type ScoreRow, weakestMetric } from "@/lib/scorecard/model";

// Scores are whole numbers out of 10 since #57.
export const SCORE_MAX = 10;

export const RANGES = { "7d": "7 days", "30d": "30 days", all: "All" } as const;
export type Range = keyof typeof RANGES;

export function parseRange(v: string | string[] | undefined): Range {
  return typeof v === "string" && v in RANGES ? (v as Range) : "7d";
}

/** A scored take: a baseline or daily recording with its five scores. */
export type Take = {
  id: string;
  createdAt: string; // ISO
  date: string; // local "2026-12-16"
  prompt: string | null;
  scores: Partial<Record<Metric, number>>;
  weakest: Metric | null;
};

export type TakeRow = { id: string; created_at: string; prompt: string | null };
export type ScoreRowLite = { recording_id: string; metric: Metric; score: number | null };

/** Takes newest first, with their scores and weakest metric. Takes with no score are left out. */
export function buildTakes(recordings: TakeRow[], scores: ScoreRowLite[], tz: string | null | undefined): Take[] {
  const byTake = new Map<string, ScoreRowLite[]>();
  for (const s of scores) {
    if (s.score == null) continue;
    byTake.set(s.recording_id, [...(byTake.get(s.recording_id) ?? []), s]);
  }
  return recordings
    .filter((r) => byTake.has(r.id))
    .map((r) => {
      const rows = byTake.get(r.id)!;
      return {
        id: r.id,
        createdAt: r.created_at,
        date: localDate(tz, new Date(r.created_at)),
        prompt: r.prompt,
        scores: Object.fromEntries(rows.map((s) => [s.metric, s.score])),
        weakest: weakestMetric(rows as unknown as ScoreRow[], null),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The takes inside the range, newest first. */
export function inRange(takes: Take[], range: Range, today: string): Take[] {
  if (range === "all") return takes;
  const from = addDays(today, -(range === "7d" ? 6 : 29));
  return takes.filter((t) => t.date >= from);
}

export type Point = { date: string; score: number };

/** One metric's scores, oldest first: one point per take. */
export function series(takes: Take[], metric: Metric): Point[] {
  return takes
    .filter((t) => t.scores[metric] != null)
    .map((t) => ({ date: t.date, score: t.scores[metric]! }))
    .reverse();
}

export type MetricRow = { metric: Metric; points: Point[]; first: number | null; latest: number | null; best: boolean };

/** Each metric's first and latest score in the range; `best` marks the biggest rise. */
export function metricRows(takes: Take[]): MetricRow[] {
  const rows = METRICS.map((metric) => {
    const points = series(takes, metric);
    return {
      metric,
      points,
      first: points[0]?.score ?? null,
      latest: points.at(-1)?.score ?? null,
      best: false,
    };
  });
  const rise = (r: MetricRow) => (r.first != null && r.latest != null ? r.latest - r.first : 0);
  const top = Math.max(...rows.map(rise));
  if (top > 0) rows.find((r) => rise(r) === top)!.best = true;
  return rows;
}

export type FocusWeekRow = {
  metric: Metric;
  startDate: string;
  day: number | null; // 1 to 7 while it runs, null once it's over
  start: number | null; // the score that made it the focus
  end: number | null; // the last take's score that week
};

/**
 * Every focus week, newest first. Its start is the baseline take's score for the metric; its end
 * is the metric's score on the last take inside the 7 days, made after the baseline: a week starts
 * from a take, and earlier takes that same day aren't part of it.
 */
export function focusWeekRows(
  weeks: (FocusWeek & { baseline_recording_id: string | null })[],
  takes: Take[],
  today: string,
): FocusWeekRow[] {
  return weeks.map((w) => {
    const startDate = w.start_date.slice(0, 10);
    const last = addDays(startDate, WEEK_DAYS - 1);
    const baseline = takes.find((t) => t.id === w.baseline_recording_id);
    // createdAt is ISO UTC from one column, so comparing the strings is safe.
    const during = takes.find(
      (t) =>
        t.id !== w.baseline_recording_id &&
        (baseline ? t.createdAt > baseline.createdAt : t.date >= startDate) &&
        t.date <= last &&
        t.scores[w.metric] != null,
    );
    return {
      metric: w.metric,
      startDate,
      day: focusDay(w, today),
      start: baseline?.scores[w.metric] ?? null,
      end: during?.scores[w.metric] ?? null,
    };
  });
}

/** "7 Dec" */
export function shortDate(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** "Wed 16 Dec" */
export function takeDate(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
