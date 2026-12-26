import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import { DashboardSkeleton } from "@/app/dashboard/DashboardSkeleton";
import { DashboardView } from "@/app/dashboard/DashboardView";
import { TabBarView } from "@/components/TabBar";
import { dashboardData } from "@/lib/dashboard/load";
import { buildRangeSessions, type RangeSessionRow } from "@/lib/range/history";
import type { ExerciseTake, ScoredTake } from "@/lib/dashboard/weekly";
import { METRICS, type Metric } from "@/lib/scorecard/model";

// Development and Vercel previews only (lib/previews.ts): Dashboard with sample data (Aditya, Melody focus week, Thu 17 Dec 2026).
// /home-preview/dashboard?state=full (default) | early | empty: weekly averages, before any Performance.
// ?state=perf1 | perf3: built around the latest Performance (#96), after one and after three.
// ?state=kept: the focus (Pause) stays below 8 while Melody is the weakest (#144).
// ?state=tie: whole-number scores, as real ones are, with Rate and Pause tied for lowest (Pause is the focus).
// ?state=missing: the latest Performance couldn't score Melody. ?state=back: the first in 4 weeks, but not the first ever.
export default function Preview(props: PageProps<"/home-preview/dashboard">) {
  if (previewsOff()) notFound();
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

const TODAY = "2026-12-17";
const TZ = "Asia/Kolkata";

// Weekly takes: a baseline, then a Performance each week; each a little better than the last.
const WEEK_SCORES: Record<Metric, number[]> = {
  rate: [6.4, 7.2, 7.8, 8.2],
  pause: [5.0, 5.6, 5.6, 6.2],
  melody: [3.6, 4.0, 4.2, 4.6],
  volume: [6.4, 6.6, 7.2, 7.0],
  tonality: [5.2, 5.6, 6.2, 6.0],
};
const VALUES: Record<Metric, number | null> = { rate: 152, pause: 6, melody: 1.9, volume: 2.5, tonality: null };
const DAYS = ["2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14"];

// `set`: what the takes after the baseline are, `daily` (before #96's Performances) or `performance`.
const TIE_SCORES: Record<Metric, number[]> = {
  rate: [3, 4, 4, 4],
  pause: [3, 3, 3, 4],
  melody: [5, 5, 6, 6],
  volume: [6, 6, 7, 8],
  tonality: [5, 6, 6, 5],
};

function takes(weeks: number, set = "daily", scores = WEEK_SCORES): ScoredTake[] {
  return DAYS.slice(4 - weeks).map((d, i) => ({
    id: `00000000-0000-4000-8000-00000000000${i}`,
    kind: i === 0 ? "baseline" : set,
    createdAt: `${d}T13:30:00Z`,
    scores: METRICS.map((m) => ({ metric: m, score: scores[m][4 - weeks + i], value: VALUES[m] })),
  }));
}
// Siren takes this week, around the goal.
const SIRENS: ExerciseTake[] = [
  { localDate: "2026-12-14", metric: "melody", result: { range_st: 6.5, min_semitones: 10 } },
  { localDate: "2026-12-15", metric: "melody", result: { range_st: 7.5, min_semitones: 10 } },
  { localDate: "2026-12-16", metric: "melody", result: { range_st: 8, min_semitones: 10 } },
];

// Emotion range: three sessions in "full", none in "early".
const RANGE_ROWS: RangeSessionRow[] = (
  [
    ["2026-11-27", 4, ["Happy", "Sad", "Angry"]],
    ["2026-12-09", 5, ["Calm", "Excited", "Doubtful"]],
    ["2026-12-16", 7, ["Tired", "Confident", "Surprised"]],
  ] as [string, number, string[]][]
).map(([day, score, labels], i) => ({
  id: `00000000-0000-4000-8000-0000000000a${i}`,
  created_at: `${day}T07:00:00Z`,
  status: "done",
  range_score: score,
  distinctness: score - 1,
  result: { emotions: labels.map((label) => ({ label })) },
}));

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const state = String((await searchParams).state ?? "full");
  if (state === "loading") return <DashboardSkeleton />;
  if (state === "empty") return <DashboardView data={null} />;
  const missing = state === "missing"; // the latest Performance couldn't score Melody
  const back = state === "back"; // one Performance in the 4 weeks, others long before
  const perf = state === "perf1" || back ? 2 : state === "perf3" || state === "kept" || state === "tie" || missing ? 4 : 0; // weeks of takes: the baseline, then Performances
  if (perf)
    return (
      <DashboardView
        data={dashboardData({
          today: TODAY,
          tz: TZ,
          joinedDay: DAYS[4 - perf],
          focusMetric: state === "tie" || state === "kept" ? "pause" : missing ? "tonality" : "melody",
          takes: takes(perf, "performance", state === "tie" ? TIE_SCORES : WEEK_SCORES).map((t, i) =>
            missing && i === perf - 1 ? { ...t, scores: t.scores.map((s) => (s.metric === "melody" ? { ...s, score: null, value: null } : s)) } : t,
          ),
          performancesEver: back ? 6 : perf - 1,
          exercises: SIRENS,
          tonalityDetail: { reasons: [{ quote: "Claims end on a rise", why: "Your voice went up at the end of a statement." }] },
          rangeSessions: perf === 4 ? buildRangeSessions(RANGE_ROWS, TZ) : [],
        })}
      />
    );
  const early = state === "early";
  return (
    <DashboardView
      data={dashboardData({
        today: TODAY,
        tz: TZ,
        joinedDay: early ? "2026-12-14" : "2026-11-23",
        focusMetric: "melody",
        takes: takes(early ? 1 : 4),
        exercises: early ? SIRENS.slice(0, 2) : SIRENS,
        tonalityDetail: { reasons: [{ quote: "Claims end on a rise", why: "Your voice went up at the end of a statement." }] },
        rangeSessions: early ? [] : buildRangeSessions(RANGE_ROWS, TZ),
      })}
    />
  );
}
