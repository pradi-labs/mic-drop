import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import { StageSkeleton } from "@/app/StageSkeleton";
import { KeepClosed } from "@/components/stage/KeepClosed";
import { StageView, type StageData } from "@/app/StageView";
import { TabBarView } from "@/components/TabBar";
import { TWISTERS } from "@/lib/stage/twisters";

// Development and Vercel previews only (lib/previews.ts): Stage with sample data (Aditya, Melody focus, day 3 of 7).
// /home-preview?state=today (default) | done | perfdone | new
// &twister=0..39: that tongue twister (4 is the longest)
// &ex=rush: Rush and Land instead of Siren, whose numbers and unit are the longest
export default function Preview(props: PageProps<"/">) {
  if (previewsOff()) notFound();
  return (
    <>
      <Suspense fallback={<KeepClosed><main className="flex-1" /></KeepClosed>}>
        <WithState searchParams={props.searchParams} />
      </Suspense>
      <TabBarView current="/" />
    </>
  );
}

const SIREN = {
  id: "M1-siren",
  metric: "melody" as const,
  title: "Siren",
  instruction: "Slide your voice up through one sentence, then down through the next.",
  duration_s: 180,
};

const RUSH = {
  id: "R5-rush-and-land",
  metric: "rate" as const,
  title: "Rush and Land",
  instruction: "Rush the details, then slow right down for the moments that matter.",
  duration_s: 300,
};

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const state = String(params.state ?? "today");
  if (state === "loading") return <main className="flex flex-1 flex-col"><StageSkeleton /></main>;
  const done = state === "done" || state === "perfdone";
  const data: StageData = {
    twister: TWISTERS[Number(params.twister ?? 0) % TWISTERS.length] ?? TWISTERS[0],
    focus:
      state === "new"
        ? null
        : {
            metric: "melody",
            day: 3,
            startScore: Number(params.start ?? 4),
            nowScore: done ? 9.1 : 6,
            // The focus started on Saturday 19 Dec (#116): Siren's semitones on each day.
            chart: {
              unit: "semitones",
              goal: { min: 8 },
              better: "higher",
              days: ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"].map((label, i) => ({
                date: `2026-12-${19 + i}`,
                label,
                value: i === 0 ? 5.2 : i === 1 ? 6.8 : i === 2 ? (done ? 11.4 : 7.3) : undefined,
              })),
            },
          },
    exercise: SIREN,
    passedToday: done ? { figure: { number: "11.4", unit: "semitones of range", goal: "Goal 8 or more" } } : null,
    nextPerformance: state === "perfdone" ? "2026-12-26" : null,
  };
  if (params.ex === "rush" && data.focus) {
    data.exercise = RUSH;
    data.focus.metric = "rate";
    data.focus.chart = {
      unit: "% slower",
      goal: { min: 20 },
      better: "higher",
      days: data.focus.chart!.days.map((d, i) => ({ ...d, value: [6, 14, 27][i] })),
    };
  }
  return <StageView data={data} ropeHref="/home-preview/performance" />;
}
