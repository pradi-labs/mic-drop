import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import { KeepClosed } from "@/components/stage/KeepClosed";
import { StageView, type StageData } from "@/app/StageView";
import { TabBarView } from "@/components/TabBar";
import { quoteFor } from "@/lib/stage/model";

// Development and Vercel previews only (lib/previews.ts): Stage with sample data (Aditya, Melody focus week, day 3).
// /home-preview?state=today (default) | quote | done | perfdone | new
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
  const state = String((await searchParams).state ?? "today");
  const done = state === "done" || state === "perfdone";
  const data: StageData = {
    quote:
      state === "quote"
        ? { text: "Speak clearly, if you speak at all; carve every word before you let it fall.", by: "Oliver Wendell Holmes Sr." }
        : { text: "Stage fright is just excitement that forgot to breathe.", by: null },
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
  if (state === "new") data.quote = quoteFor("2026-12-16");
  return <StageView data={data} ropeHref="/home-preview/performance" />;
}
