// Home (#42, plan 2.2): the streak, this week's focus and today's exercise, worked out from rows.
// Pure functions, so the dev preview and the real page share them.

import { FIX, type Metric } from "@/lib/scorecard/model";

export const WEEK_DAYS = 7;
export const DEFAULT_TZ = "Asia/Kolkata";

// Day 5 has one exercise per metric (#40): the one the analysis service can check. The
// scorecard's "Fix it" opens the same one.
export const TODAYS_EXERCISE: Record<Metric, string> = Object.fromEntries(
  Object.entries(FIX).map(([metric, fix]) => [metric, fix.id]),
) as Record<Metric, string>;

export type FocusWeek = { metric: Metric; start_date: string; baseline_recording_id: string | null };
export type Streak = { current_streak: number; longest_streak: number | null; last_done: string | null };
export type Exercise = { id: string; metric: Metric; title: string; instruction: string; duration_s: number };
export type Session = { exercise_id: string; local_date: string; passed: boolean | null; result: { summary?: string } | null };

/** "2026-12-16" in the user's time zone. A bad zone falls back to India, like the service. */
export function localDate(tz: string | null | undefined, now: Date = new Date()): string {
  try {
    return now.toLocaleDateString("en-CA", { timeZone: tz || DEFAULT_TZ });
  } catch {
    return now.toLocaleDateString("en-CA", { timeZone: DEFAULT_TZ });
  }
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Day 1 to 7 of the running week, or null once it's over (day 8 picks again, #44). A start date
 * after today (a move to a time zone behind the one the week started in) is day 1: the service
 * counts that week as running too, so Home must not ask for a new one.
 */
export function focusDay(week: FocusWeek | null, today: string): number | null {
  if (!week) return null;
  const n = daysBetween(week.start_date.slice(0, 10), today) + 1;
  return n <= WEEK_DAYS ? Math.max(1, n) : null;
}

/** Monday to Sunday of the week `today` falls in. */
export function weekDates(today: string): string[] {
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  return Array.from({ length: 7 }, (_, i) => addDays(today, i - dow));
}

export type Dot = { date: string; letter: string; state: "done" | "today" | "missed" | "ahead" };

export function weekDots(today: string, doneDates: Set<string>): Dot[] {
  return weekDates(today).map((date, i) => ({
    date,
    letter: "MTWTFSS"[i],
    state: doneDates.has(date) ? "done" : date === today ? "today" : date < today ? "missed" : "ahead",
  }));
}

/**
 * The streak line. The view counts a run that ended today or yesterday as current; a day is
 * done once any exercise was passed.
 */
export function streakText(streak: Streak | null, doneToday: boolean): { title: string; hint: string | null } {
  const n = streak?.current_streak ?? 0;
  if (n > 0) return { title: `${n}-day streak`, hint: doneToday ? null : "Do today’s exercise to keep it." };
  if (streak?.last_done) return { title: "New streak", hint: "Streaks restart. Your scores didn’t. Today counts as day one." };
  return { title: "No streak yet", hint: "Do today’s exercise to start one." };
}
