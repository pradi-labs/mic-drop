// Stage (design v2): the daily line, the week's day count, and each day's score for the focus
// metric. Pure functions, so the page, the dev preview and checks share them.

import { addDays, weekDates } from "@/lib/home/model";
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

/**
 * Monday to Sunday: each day's best score from the week's exercise takes, null for a past day
 * with none, undefined for a day still to come.
 */
export function dayScores(attempts: Attempt[], today: string): (number | null | undefined)[] {
  return weekDates(today).map((date) => {
    if (date > today) return undefined;
    const scores = attempts.filter((a) => a.local_date === date).map((a) => exerciseScore(a.result, a.passed)).filter((s): s is number => s != null);
    return scores.length ? Math.max(...scores) : null;
  });
}

/** "up 1 since Mon", "down 0.5 since Mon", "same as Mon", or null with fewer than 2 days. */
export function weekDelta(days: (number | null | undefined)[]): string | null {
  const got = days.filter((d): d is number => typeof d === "number");
  if (got.length < 2) return null;
  const first = days.findIndex((d) => typeof d === "number");
  const label = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][first];
  const diff = Math.round((got.at(-1)! - got[0]) * 10) / 10;
  if (diff === 0) return `same as ${label}`;
  return `${diff > 0 ? "up" : "down"} ${Math.abs(diff)} since ${label}`;
}

// ---------- Tries ----------

export const TRIES_PER_DAY = 3;

/** Today's takes of this exercise, and whether one passed. */
export function triesToday(attempts: Attempt[], exerciseId: string | null, today: string, idOf: (a: Attempt) => string) {
  const mine = attempts.filter((a) => a.local_date === today && idOf(a) === exerciseId);
  return { used: mine.length, passed: mine.find((a) => a.passed) ?? null };
}
