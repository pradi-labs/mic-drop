import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DashboardView } from "@/app/dashboard/DashboardView";
import { TabBarView } from "@/components/TabBar";
import {
  buildTakes,
  focusWeekRows,
  inRange,
  metricRows,
  parseRange,
  type ScoreRowLite,
  series,
  type TakeRow,
} from "@/lib/dashboard/model";
import { addDays, type FocusWeek, localDate, weekDots } from "@/lib/home/model";
import { buildRangeSessions, rangeSummary, type RangeSessionRow, sessionsInRange } from "@/lib/range/history";
import { METRICS } from "@/lib/scorecard/model";

// Development only: Dashboard with example rows (#60).
// /home-preview/dashboard?state=full (default) | few | empty, and &range=7d | 30d | all
export default function Preview(props: PageProps<"/home-preview/dashboard">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
        <h1 className="pb-4 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Dashboard</h1>
        <Suspense fallback={null}>
          <WithState searchParams={props.searchParams} />
        </Suspense>
      </main>
      <TabBarView current="/dashboard" />
    </>
  );
}

const PROMPTS = ["Tell me about yourself", "Your superpower, in one story", "A time you changed your mind"];
// Scores out of 10 per take, oldest first: rate, pause, melody, volume, tonality.
const SCORES = [
  [6, 4, 3, 6, 5],
  [7, 4, 4, 6, 5],
  [7, 5, 4, 7, 6],
  [7, 5, 3, 7, 6],
  [8, 5, 5, 7, 6],
  [8, 6, 5, 7, 6],
  [8, 6, 6, 8, 7],
  [7, 6, 5, 7, 6],
  [8, 7, 6, 8, 7],
  [8, 7, 7, 8, 7],
];

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const state = params.state ?? "full";
  const range = parseRange(params.range);
  await connection(); // "today" is read at request time
  const tz = "Asia/Kolkata";
  const today = localDate(tz);

  const count = state === "empty" ? 0 : state === "few" ? 2 : SCORES.length;
  // One take every 3 days up to today, so 7 days, 30 days and All differ.
  const recordings: TakeRow[] = Array.from({ length: count }, (_, i) => {
    const day = addDays(today, -3 * (count - 1 - i));
    return { id: `take-${i}`, created_at: `${day}T06:30:00Z`, prompt: PROMPTS[i % PROMPTS.length] };
  });
  const scores: ScoreRowLite[] = recordings.flatMap((r, i) =>
    METRICS.map((metric, m) => ({ recording_id: r.id, metric, score: SCORES[i][m] })),
  );
  const takes = buildTakes(recordings, scores, tz);
  const weekRows: FocusWeek[] =
    state === "full"
      ? [
          { metric: "melody", start_date: addDays(today, -2), baseline_recording_id: "take-8" },
          { metric: "pause", start_date: addDays(today, -9), baseline_recording_id: "take-6" },
          { metric: "melody", start_date: addDays(today, -21), baseline_recording_id: "take-2" },
        ]
      : state === "few"
        ? [{ metric: "melody", start_date: addDays(today, -3), baseline_recording_id: "take-0" }]
        : [];
  const weeks = focusWeekRows(weekRows, takes, today);
  const shown = inRange(takes, range, today);
  const focus = weeks[0]?.day != null ? weeks[0] : null;
  const done = new Set([addDays(today, -1), addDays(today, -2)]);
  // Emotion range: three sessions in "full" (the oldest outside 7 days), none otherwise.
  const TRIALS: [number, number, string[]][] = [
    [-20, 4, ["Happy", "Sad", "Angry"]],
    [-5, 5, ["Calm", "Excited", "Doubtful"]],
    [-1, 7, ["Tired", "Confident", "Surprised"]],
  ];
  const rangeRows: RangeSessionRow[] =
    state === "full"
      ? TRIALS.map(([d, score, labels], i) => ({
          id: `00000000-0000-4000-8000-00000000000${i}`,
          created_at: `${addDays(today, d)}T07:00:00Z`,
          status: "done",
          range_score: score,
          distinctness: score - 1,
          result: { emotions: labels.map((label) => ({ label })) },
        }))
      : [];
  const allRange = buildRangeSessions(rangeRows, tz);
  const rangeShown = sessionsInRange(allRange, range, today);
  return (
    <DashboardView
      base="/home-preview/dashboard"
      data={{
        range,
        streak: { current: state === "empty" ? 0 : 2, longest: state === "full" ? 6 : 2 },
        dots: weekDots(today, done),
        focus,
        focusPoints: focus ? series(shown, focus.metric) : [],
        metrics: metricRows(shown),
        weeks,
        takes: shown,
        anyTakes: takes.length > 0,
        rangeSessions: { shown: rangeShown, summary: rangeSummary(rangeShown), any: allRange.length > 0 },
      }}
    />
  );
}
