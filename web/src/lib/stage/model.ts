// Stage (design v2): the daily line, the week's day count, and each day's score for the focus
// metric. Pure functions, so the page, the dev preview and checks share them.

import { addDays } from "@/lib/home/model";
import { type Measure, measureOf } from "@/lib/exercise/model";
import { SCORE_MAX } from "@/lib/scorecard/model";

// ---------- Today's line ----------

export type Quote = { text: string; by: string | null }; // by null: Mic Drop's own line

// Mostly our own lines; now and then a short line from an author long out of copyright.
const OURS = [
  "Stage fright is just excitement that forgot to breathe.",
  "Nobody remembers the um. They remember how you ended.",
  "Slow down. The good bit deserves a run-up.",
  "A pause is the audience catching up with you.",
  "Your voice has more notes than you use. Find one more today.",
  "Say it like you mean it, then mean it a little more.",
  "Land the last word. That’s the one they take home.",
  "Loud isn’t confident. Clear is.",
  "Smile on the inside. They can hear it.",
  "One minute a day. Small reps, big room.",
];
const AUTHORS: Quote[] = [
  { text: "Speak clearly, if you speak at all; carve every word before you let it fall.", by: "Oliver Wendell Holmes Sr." },
  { text: "Speech is power: speech is to persuade, to convert, to compel.", by: "Ralph Waldo Emerson" },
];

/** One line per day, the same all day: an author's every fourth day, ours otherwise. */
export function quoteFor(day: string): Quote {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  if (n % 4 === 3) return AUTHORS[Math.floor(n / 4) % AUTHORS.length];
  return { text: OURS[n % OURS.length], by: null };
}

// ---------- The week ----------

/** Day 1 (Monday) to 7 (Sunday): weeks run Monday to Sunday. */
export function dayOfWeek(today: string): number {
  return ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

export function monday(today: string): string {
  return addDays(today, 1 - dayOfWeek(today));
}

// ---------- An exercise result as a score out of 10 ----------

/**
 * How close a take came to its goal, out of 10: the goal itself is 8, a quarter better than
 * the goal is 10, half the goal is 4. One rule for every exercise, so a pass is always 8 or
 * more, and the focus metric gets a point for each day you practise.
 */
const AT_GOAL = 8;
const RANGE_PASS = 6; // Emotion range passes at 6 / 10 (#70)

function fromRatio(ratio: number): number {
  return Math.round(Math.min(SCORE_MAX, Math.max(0, AT_GOAL * ratio)) * 10) / 10;
}

export type ExerciseResult = Record<string, unknown> | null;

/** The day score for one exercise take, or null when its result has nothing to compare. */
export function exerciseScore(result: ExerciseResult, passed: boolean | null = null): number | null {
  if (!result) return null;
  const score = rawScore(result);
  const failed = (passed ?? result.passed) === false; // the session's `passed` column, else the result's
  // A pass is 8 or more, so a take that didn't pass stays under 8, whatever else it got right
  // (a Spotlight Flight round can clear 7 in 10 lines and still miss its loud lines).
  return score != null && failed ? Math.min(score, AT_GOAL - 0.1) : score;
}

function rawScore(result: Record<string, unknown>): number | null {
  const n = (k: string) => (typeof result[k] === "number" ? (result[k] as number) : null);
  // Emotion range: out of 10 with a pass mark of 6, so 6 is "at the goal" like the others.
  if (n("range_score") != null) return fromRatio(n("range_score")! / RANGE_PASS);
  // At least a goal: M1 semitones, Spotlight Flight lines.
  if (n("range_st") != null && n("min_semitones")) return fromRatio(n("range_st")! / n("min_semitones")!);
  // Spotlight Flight saves cleared and gates; the pass mark is 7 in 10 lines.
  if (n("cleared") != null && n("gates")) return fromRatio(n("cleared")! / Math.ceil(n("gates")! * 0.7));
  // At most a goal: P1 fillers, V2 end drop. Zero is as good as it gets.
  const atMost = (v: number | null, goal: number | null) =>
    v == null || goal == null ? null : v <= 0 ? SCORE_MAX : fromRatio(goal / v);
  const fillerGoal = Math.max(n("max_per_min") ?? 0, n("baseline_target") ?? 0) || null;
  if (n("fillers_per_min") != null) return atMost(n("fillers_per_min"), fillerGoal);
  if (n("end_drop_db") != null) return atMost(n("end_drop_db"), n("max_db"));
  // Inside a band: R1 words a minute. Inside is 8 or more; outside loses ground with distance.
  const wpm = n("wpm");
  const lo = n("min_wpm");
  const hi = n("max_wpm");
  if (wpm != null && lo != null && hi != null) {
    if (wpm >= lo && wpm <= hi) {
      const mid = (lo + hi) / 2;
      return fromRatio(1.25 - (0.25 * Math.abs(wpm - mid)) / ((hi - lo) / 2));
    }
    return fromRatio(wpm < lo ? wpm / lo : hi / wpm);
  }
  return null;
}

export type Attempt = { local_date: string; passed: boolean | null; result: ExerciseResult; created_at?: string };

// ---------- The focus, 7 days at a time (#116) ----------

const FOCUS_DAYS = 7;

/**
 * Where today falls in the focus that started on `start`: the first of its 7 days, and today's
 * number (1 to 7). A focus with no Performance since carries on, 7 days at a time.
 */
export function focusPeriod(start: string, today: string): { from: string; day: number } {
  const n = Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000));
  return { from: addDays(start, FOCUS_DAYS * Math.floor(n / FOCUS_DAYS)), day: (n % FOCUS_DAYS) + 1 };
}

export type MeasureDay = { date: string; label: string; value: number | null | undefined };
export type MeasureChartData = { days: MeasureDay[]; unit: string; goal: Measure["goal"]; better: Measure["better"] };

/**
 * Stage's graph: the exercise's own number on each of the focus's 7 days, from that day's best
 * take (by exerciseScore, so "best" means closest to the goal whichever way it points). null is
 * a past day with none, undefined a day still to come. null when no take has a number yet.
 */
export function measureDays(attempts: Attempt[], from: string, today: string): MeasureChartData | null {
  let shape: Measure | null = null;
  const days = Array.from({ length: FOCUS_DAYS }, (_, i): MeasureDay => {
    const date = addDays(from, i);
    const label = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
    if (date > today) return { date, label, value: undefined };
    const best = attempts
      .filter((a) => a.local_date === date && measureOf(a.result))
      .sort((x, y) => (exerciseScore(y.result, y.passed) ?? 0) - (exerciseScore(x.result, x.passed) ?? 0))[0];
    const m = best ? measureOf(best.result) : null;
    if (m) shape = m;
    return { date, label, value: m ? m.value : null };
  });
  const s = shape as Measure | null;
  return s ? { days, unit: s.unit, goal: s.goal, better: s.better } : null;
}

const one = (v: number) => (Math.round(v * 10) / 10).toString();

/** "up 2.4 semitones since Thu", and whether that's the right way, or null with fewer than 2 days. */
export function measureDelta(chart: MeasureChartData): { text: string; good: boolean } | null {
  const got = chart.days.filter((d): d is MeasureDay & { value: number } => typeof d.value === "number");
  if (got.length < 2) return null;
  const first = got[0];
  const last = got.at(-1)!;
  const diff = Math.round((last.value - first.value) * 10) / 10;
  if (diff === 0) return { text: `same as ${first.label}`, good: true };
  const { min, max } = chart.goal;
  const gap = (v: number) => (min != null && v < min ? min - v : max != null && v > max ? v - max : 0);
  const good = chart.better === "higher" ? diff > 0 : chart.better === "lower" ? diff < 0 : gap(last.value) <= gap(first.value);
  return { text: `${diff > 0 ? "up" : "down"} ${one(Math.abs(diff))} ${chart.unit} since ${first.label}`, good };
}

// ---------- Tries ----------

export const TRIES_PER_DAY = 3;

/** Today's takes of this exercise, and whether one passed. */
export function triesToday(attempts: Attempt[], exerciseId: string | null, today: string, idOf: (a: Attempt) => string) {
  const mine = attempts.filter((a) => a.local_date === today && idOf(a) === exerciseId);
  return { used: mine.length, passed: mine.find((a) => a.passed) ?? null };
}
