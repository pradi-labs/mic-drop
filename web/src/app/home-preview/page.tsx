import { notFound } from "next/navigation";
import { TabBarView } from "@/components/TabBar";
import { connection } from "next/server";
import { Suspense } from "react";
import { HomeView, RecordCard, StreakRow, type HomeData } from "../HomeView";
import { type Exercise, localDate, streakText, weekDots, addDays } from "@/lib/home/model";

// Development only: Stage (was Home) with example rows (#42, #59).
// /home-preview?state=today (default) | done | broken | none | day7 | first
const SIREN: Exercise = {
  id: "M1-siren",
  metric: "melody",
  title: "Siren",
  instruction: "Glide from your lowest note to your highest and back.",
  duration_s: 60,
};

export default function Preview(props: PageProps<"/home-preview">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
        <header className="flex h-11 items-center">
          <span className="font-display text-xl font-semibold leading-none tracking-[-0.01em]">Mic Drop</span>
        </header>
        <div className="py-5">
          <p className="font-voice text-[26px] italic leading-[1.25]">Hey Prashasti.</p>
        </div>
        <Suspense fallback={null}>
          <WithState searchParams={props.searchParams} />
        </Suspense>
      </main>
      <TabBarView current="/" />
    </>
  );
}

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const state = (await searchParams).state ?? "today";
  await connection(); // "today" is read at request time
  const today = localDate("Asia/Kolkata");
  const back = (n: number) => addDays(today, -n);
  const done = new Set(state === "broken" || state === "none" || state === "first" ? [back(3)] : [back(1), back(2)]);
  if (state === "done") done.add(today);
  const streak =
    state === "none" || state === "first"
      ? null
      : { current_streak: state === "broken" ? 0 : done.size, longest_streak: 3, last_done: state === "broken" ? back(3) : back(1) };
  const data: HomeData = {
    focus:
      state === "none" || state === "first"
        ? null
        : { metric: "melody", day: state === "day7" ? 7 : 3, startScore: 2, latestScore: state === "today" ? 2 : 3 },
    exercise: SIREN,
    passedToday:
      state === "done"
        ? { exercise_id: SIREN.id, local_date: today, passed: true, result: { summary: "11.4 semitones of range" } }
        : null,
  };
  return (
    <>
      <HomeView data={data} />
      <RecordCard first={state === "first"} />
      {/* On Dashboard in the app (#59); shown here so the preview still covers the streak states. */}
      <p className="mt-8 mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-2">Dashboard</p>
      <StreakRow streak={streakText(streak, done.has(today))} dots={weekDots(today, done)} />
    </>
  );
}
