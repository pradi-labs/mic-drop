import { localDate } from "@/lib/home/model";
import { type Metric, reasons } from "@/lib/scorecard/model";
import { monday } from "@/lib/stage/model";
import { weekNumber } from "@/lib/stage/week";
import type { DashboardData } from "@/app/dashboard/DashboardView";
import {
  type ExerciseTake,
  metricCards,
  orderByPerformance,
  orderCards,
  overallPerformances,
  overallWeeks,
  performanceCards,
  performancesOf,
  type ScoredTake,
  summaryLine,
  weeksShown,
} from "./weekly";
import { addDays } from "@/lib/home/model";
import { type RangeSession, sessionsSince } from "@/lib/range/history";

/** The Dashboard's data from plain rows: shared by the page and the dev preview. */
export function dashboardData(input: {
  today: string;
  tz: string | null | undefined;
  joinedDay: string;
  focusMetric: Metric | null; // the focus now: the latest Performance kept it or picked it (#116, #144)
  takes: ScoredTake[];
  performancesEver?: number | null; // scored ones, older than the 4 weeks too; null if unknown
  exercises: ExerciseTake[];
  tonalityDetail: Record<string, unknown> | null;
  rangeSessions?: RangeSession[]; // all scored Emotion range sessions, newest first
}): DashboardData | null {
  const { today, tz, takes, exercises } = input;
  if (!takes.length && !exercises.length) return null;
  const days = [...takes.map((t) => localDate(tz, new Date(t.createdAt))), ...exercises.map((e) => e.localDate)].sort();
  const weeks = weeksShown(today, days[0] ?? null);
  const from = weeks[0].monday;
  const inWindow = takes.filter((t) => localDate(tz, new Date(t.createdAt)) >= from);
  const exInWindow = exercises.filter((e) => e.localDate >= from);
  const weeksWithData = new Set(
    [...inWindow.map((t) => monday(localDate(tz, new Date(t.createdAt)))), ...exInWindow.map((e) => monday(e.localDate))],
  ).size;
  // Once a Performance is in (#96), the Dashboard is built around the latest one: each card
  // is that Performance's score, its graph one point a Performance. Before that, weekly averages.
  const perfs = performancesOf(inWindow, tz);
  const byPerf = perfs.length > 0;
  const cards = byPerf ? performanceCards(perfs) : metricCards(inWindow, exInWindow, weeks, today, tz);
  const ordered = byPerf ? orderByPerformance(cards, input.focusMetric) : orderCards(cards, input.focusMetric);
  const weakest = ordered.focus?.metric;
  const focusLabel = !byPerf
    ? ordered.focusIsWeakest
      ? "Weakest · this week’s focus"
      : "This week’s focus"
    : weakest && weakest === input.focusMetric
      ? "Weakest · this week’s focus"
      : "Weakest";
  return {
    performances: perfs.length,
    firstPerformance: perfs.length === 1 && (input.performancesEver ?? 1) <= 1,
    focusLabel,
    otherFocus: input.focusMetric !== weakest ? input.focusMetric : null,
    summary: summaryLine(
      weeksWithData,
      weekNumber(input.joinedDay, today),
      inWindow.length + exInWindow.length,
      inWindow.filter((t) => t.kind === "performance").length,
    ),
    early: !byPerf && weeksWithData < 2,
    ordered,
    overall: byPerf ? overallPerformances(perfs) : overallWeeks(cards, weeks, inWindow, tz),
    tonalityQuote: reasons(input.tonalityDetail)[0]?.quote ?? null,
    rangeSessions: sessionsSince(input.rangeSessions ?? [], from),
  };
}

/** The first day the Dashboard reads from: 4 Mondays back. */
export function windowStart(today: string): string {
  return addDays(monday(today), -21);
}
