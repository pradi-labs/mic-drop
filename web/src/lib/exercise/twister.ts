/** What the tongue twister's check measured (#165): the two things the result shows, each with its goal. */
export type TwisterScore = { clear: number; clearGoal: number; pace: number; paceGoal: number };

export function twisterOf(result: Record<string, unknown> | null | undefined): TwisterScore | null {
  const n = (k: string) => (typeof result?.[k] === "number" ? (result[k] as number) : null);
  const [clear, clearGoal, pace, paceGoal] = [n("clear_pct"), n("min_clear_pct"), n("pace_wpm"), n("min_pace_wpm")];
  if (clear == null || clearGoal == null || pace == null || paceGoal == null) return null;
  return { clear, clearGoal, pace, paceGoal };
}
