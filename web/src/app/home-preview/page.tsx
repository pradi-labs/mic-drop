import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import { KeepClosed } from "@/components/stage/KeepClosed";
import { StageView, type StageData } from "@/app/StageView";
import { TabBarView } from "@/components/TabBar";
import { TWISTERS } from "@/lib/stage/twisters";

// Development and Vercel previews only (lib/previews.ts): Stage with sample data (Aditya, Melody focus week, day 3).
// /home-preview?state=today (default) | done | perfdone | new
// &twister=0..39: that tongue twister (4 is the longest)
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
  instruction: "Glide from your lowest note to your highest and back, three times.",
  duration_s: 60,
};

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const state = String(params.state ?? "today");
  const done = state === "done" || state === "perfdone";
  const data: StageData = {
    twister: TWISTERS[Number(params.twister ?? 0) % TWISTERS.length] ?? TWISTERS[0],
    focus:
      state === "new"
        ? null
        : {
            metric: "melody",
            day: 3,
            startScore: 4,
            nowScore: done ? 9.1 : 6,
            days: [4, 4.8, done ? 9.1 : 6, undefined, undefined, undefined, undefined],
          },
    exercise: SIREN,
    passedToday: done ? { figure: { number: "11.4", unit: "semitones of range", goal: "Goal 10 or more" } } : null,
    performanceDone: state === "perfdone",
  };
  return <StageView data={data} ropeHref="/home-preview/performance" />;
}
