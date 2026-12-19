// Emotion range history for the Dashboard (#70): one row per scored session. Pure functions.

import type { Range } from "@/lib/dashboard/model";
import { addDays, localDate } from "@/lib/home/model";

// T5-emotion-range's check_params.pass_range (the report, #75, uses the same goal).
const PASS_RANGE = 6;

/** A row of emotion_sessions, as the Dashboard reads it. */
export type RangeSessionRow = {
  id: string;
  created_at: string;
  status: string;
  range_score: number | null;
  distinctness: number | null;
  result: { emotions?: { label?: string }[] } | null;
};

export type RangeSession = {
  id: string;
  createdAt: string;
  date: string; // local "2026-12-16"
  emotions: string[]; // labels, in the order they were read
  score: number;
  distinctness: number | null;
  passed: boolean;
};

/** Scored sessions, newest first. Unfinished and failed ones are left out. */
export function buildRangeSessions(rows: RangeSessionRow[], tz: string | null | undefined): RangeSession[] {
  return rows
    .filter((r) => r.status === "done" && r.range_score != null)
    .map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      date: localDate(tz, new Date(r.created_at)),
      emotions: (r.result?.emotions ?? []).map((e) => e.label ?? "").filter(Boolean),
      score: r.range_score as number,
      distinctness: r.distinctness,
      passed: (r.range_score as number) >= PASS_RANGE,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The sessions inside the Dashboard's range, as for takes. */
export function sessionsInRange(sessions: RangeSession[], range: Range, today: string): RangeSession[] {
  if (range === "all") return sessions;
  const from = addDays(today, -(range === "7d" ? 6 : 29));
  return sessions.filter((s) => s.date >= from);
}

export type RangeSummary = {
  points: { date: string; score: number }[]; // oldest first
  first: number | null;
  latest: number | null;
};

export function rangeSummary(sessions: RangeSession[]): RangeSummary {
  const points = [...sessions].reverse().map((s) => ({ date: s.date, score: s.score }));
  return { points, first: points[0]?.score ?? null, latest: points.at(-1)?.score ?? null };
}
