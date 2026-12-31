// The exercise screen (#43, plan 1.5 and 2.2): what it needs from the `exercises` row, and how
// it reads the check that /analyze returns for a `kind = 'exercise'` take (#40, #45).

import { type PaceRow, type StoryLine, cardsOf, storyOf, tapsNote } from "./rush";
import { type TwisterScore, twisterOf } from "./twister";
import { LABEL, type Metric } from "@/lib/scorecard/model";

/** What an exercise practises: a scored metric, or Articulation (#123), which has exercises but no score. */
export type Group = Metric | "articulation";
export const GROUP_LABEL: Record<Group, string> = { ...LABEL, articulation: "Articulation" };

export type ExerciseRow = {
  id: string;
  metric: Group;
  title: string;
  instruction: string;
  steps: string[];
  duration_s: number;
  script: string | null;
  goal: string;
  check_type: string;
};

/** passed: true or false, or null when nothing could be measured ("try again", not "failed"). */
export type Outcome = { passed: boolean | null; summary: string; figure?: Figure | null; cards?: PaceRow[] | null; story?: StoryLine[] | null; twister?: TwisterScore | null; note?: string | null };

export const PACE_WPM = 140; // R1: the bar shows where you should be at this pace

/** The check from the /analyze reply. Before #45 is deployed there's none: a plain "not yet". */
export function outcomeFrom(reply: Record<string, unknown>): Outcome {
  const ex = reply.exercise as { passed?: unknown; result?: { summary?: unknown } } | undefined;
  if (!ex || typeof ex !== "object")
    return { passed: null, summary: "Exercise checks aren't switched on yet, so this take wasn't checked." };
  const passed = ex.passed === true ? true : ex.passed === false ? false : null;
  const summary = typeof ex.result?.summary === "string" && ex.result.summary ? ex.result.summary : null;
  return {
    passed,
    summary: summary ?? (passed === null ? "Couldn't measure this one. Try it again a little louder." : ""),
    figure: figureOf(resultFrom(reply)),
    cards: cardsOf(resultFrom(reply)),
    story: storyOf(resultFrom(reply)),
    twister: twisterOf(resultFrom(reply)),
    note: tapsNote(resultFrom(reply)),
  };
}

/** "1 min", "90 s", "2 min". */
export function durationText(seconds: number): string {
  return seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} s`;
}

/** R1's pace bar: the share of the passage you should have read by now at PACE_WPM. */
export function paceShare(script: string, elapsedS: number): number {
  const words = script.split(/\s+/).filter(Boolean).length;
  return words ? Math.min(1, (elapsedS * PACE_WPM) / 60 / words) : 0;
}

// The line shown while recording, where there's nothing to read (P1).
export function cue(ex: ExerciseRow, promptText: string | null): string {
  if (promptText) return promptText;
  return ex.instruction;
}

// ---------- Design v2: the result's big number ----------

/** "11.4" "semitones of range" "Goal 10 or more": what the pass and fail screens show. */
/** `tip`: one line on what to work on, when the check has one. */
export type Figure = { number: string; unit: string; goal: string; tip?: string };

const one = (v: number) => (Math.round(v * 10) / 10).toString();

/** The plain number from a check's result, or null when the result has none to show. */
export function figureOf(result: Record<string, unknown> | null | undefined): Figure | null {
  if (!result) return null;
  const n = (k: string) => (typeof result[k] === "number" ? (result[k] as number) : null);
  if (n("clear_pct") != null)
    return {
      number: `${n("clear_pct")}%`,
      unit: "of the words clear",
      goal: `Goal ${n("min_clear_pct")}% at ${n("min_pace_wpm")}+ words a minute`,
      tip: typeof result.tip === "string" ? result.tip : undefined,
    };
  if (n("slower_pct") != null)
    return {
      number: `${n("slower_pct")}%`,
      unit: "slower at your big moments",
      goal: n("rest_wpm") != null
        ? `Goal ${n("min_slower_pct")}% at ${n("min_landed")} of ${n("moments")}. The rest of your story: ${n("rest_wpm")} words a minute`
        : `Goal ${n("min_slower_pct")}%. Fast cards ${n("fast_wpm")} words a minute, goal ${n("fast_goal_wpm")}`,
      tip: typeof result.tip === "string" ? result.tip : undefined,
    };
  if (n("range_st") != null)
    return { number: one(n("range_st")!), unit: "semitones of range", goal: `Goal ${one(n("min_semitones") ?? 10)} or more` };
  if (n("fillers_per_min") != null) {
    const target = n("baseline_target");
    const limit = n("max_per_min") ?? 2;
    const goal = target != null && target > limit ? `Goal ${one(target)} or fewer, half your usual` : `Goal ${one(limit)} or fewer`;
    return { number: one(n("fillers_per_min")!), unit: "fillers a minute", goal };
  }
  if (n("wpm") != null)
    return { number: String(Math.round(n("wpm")!)), unit: "words a minute", goal: `Goal ${n("min_wpm")} to ${n("max_wpm")}` };
  if (n("end_drop_db") != null)
    return { number: one(n("end_drop_db")!), unit: "dB drop at your endings", goal: `Goal ${one(n("max_db") ?? 2)} or less` };
  if (n("range_score") != null) return { number: String(n("range_score")), unit: "out of 10 for range", goal: "Goal 6 or more" };
  return null;
}

/**
 * The exercise's own number for a take (#116), for Stage's graph: what the check measures, in
 * its own unit, with the goal it checks against. Not the Dashboard's 0 to 10 score: Siren wants
 * your pitch pushed to the extremes, which isn't what the Melody score rewards in speech.
 */
export type Measure = { value: number; unit: string; goal: { min?: number; max?: number }; better: "higher" | "lower" | "band" };

export function measureOf(result: Record<string, unknown> | null | undefined): Measure | null {
  if (!result) return null;
  const n = (k: string) => (typeof result[k] === "number" ? (result[k] as number) : null);
  if (n("range_st") != null) return { value: n("range_st")!, unit: "semitones", goal: { min: n("min_semitones") ?? 10 }, better: "higher" };
  if (n("slower_pct") != null) return { value: n("slower_pct")!, unit: "% slower", goal: { min: n("min_slower_pct") ?? 20 }, better: "higher" };
  if (n("fillers_per_min") != null) {
    const limit = n("max_per_min") ?? 2;
    const target = n("baseline_target");
    return { value: n("fillers_per_min")!, unit: "fillers a minute", goal: { max: target != null && target > limit ? target : limit }, better: "lower" };
  }
  if (n("wpm") != null) {
    const goal = { min: n("min_wpm") ?? undefined, max: n("max_wpm") ?? undefined };
    return { value: n("wpm")!, unit: "words a minute", goal, better: "band" };
  }
  if (n("end_drop_db") != null) return { value: n("end_drop_db")!, unit: "dB drop", goal: { max: n("max_db") ?? 2 }, better: "lower" };
  if (n("range_score") != null) return { value: n("range_score")!, unit: "out of 10", goal: { min: 6 }, better: "higher" };
  if (n("cleared") != null && n("gates")) return { value: n("cleared")!, unit: "lines cleared", goal: { min: Math.ceil(n("gates")! * 0.7) }, better: "higher" };
  return null;
}

/** The check's result numbers from an /analyze reply, for figureOf. */
export function resultFrom(reply: Record<string, unknown>): Record<string, unknown> | null {
  const ex = reply.exercise as { result?: Record<string, unknown> } | undefined;
  return ex?.result && typeof ex.result === "object" ? ex.result : null;
}
