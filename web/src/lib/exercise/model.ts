// The exercise screen (#43, plan 1.5 and 2.2): what it needs from the `exercises` row, and how
// it reads the check that /analyze returns for a `kind = 'exercise'` take (#40, #45).

import type { Metric } from "@/lib/scorecard/model";

export type ExerciseRow = {
  id: string;
  metric: Metric;
  title: string;
  instruction: string;
  steps: string[];
  duration_s: number;
  script: string | null;
  goal: string;
  check_type: string;
};

/** passed: true or false, or null when nothing could be measured ("try again", not "failed"). */
export type Outcome = { passed: boolean | null; summary: string };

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

// The line shown while recording, where there's nothing to read (M1, P1).
export function cue(ex: ExerciseRow, promptText: string | null): string {
  if (ex.check_type === "pitch_range") return "Glide on “ng”, lowest to highest and back, 5 times.";
  if (promptText) return promptText;
  return ex.instruction;
}
