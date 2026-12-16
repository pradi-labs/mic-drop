"use client";

import { Result } from "@/app/exercise/[id]/ExerciseScreen";
import type { ExerciseRow } from "@/lib/exercise/model";

const SUMMARY: Record<string, string> = {
  pass: "11.4 semitones of range, goal 10 or more",
  fail: "7.2 semitones of range, goal 10 or more",
  unmeasured: "Couldn't hear enough voice to measure.",
};

export function ResultPreview({ exercise, state }: { exercise: ExerciseRow; state: "pass" | "fail" | "unmeasured" }) {
  const passed = state === "pass" ? true : state === "fail" ? false : null;
  return <Result exercise={exercise} outcome={{ passed, summary: SUMMARY[state] }} onAgain={() => location.reload()} />;
}
