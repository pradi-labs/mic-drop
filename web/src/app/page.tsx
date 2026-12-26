import { cacheLife } from "next/cache";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StageSkeleton } from "./StageSkeleton";
import { StageView, type StageData } from "./StageView";
import { KeepClosed } from "@/components/stage/KeepClosed";
import { inAppExercises } from "@/lib/exercise/inApp";
import { figureOf } from "@/lib/exercise/model";
import { addDays, type FocusWeek, localDate } from "@/lib/home/model";
import { type Attempt, exerciseScore, focusPeriod, measureDays } from "@/lib/stage/model";
import { nextPerformanceOn } from "@/lib/stage/performed";
import { twisterFor } from "@/lib/stage/twisters";
import { createClient } from "@/lib/supabase/server";
import { TAB_DATA_LIFE } from "@/lib/tabCache";

// Stage (design v2): today's line, the focus and today's exercise, the exercise's own number day
// by day, and the rope for the Performance. A focus runs 7 days from the last Performance, which
// kept it or picked it (#144), and the next one opens 7 days after that (#116).
export default function Stage() {
  return (
    <Suspense fallback={<KeepClosed><main className="flex flex-1 flex-col"><StageSkeleton /></main></KeepClosed>}>
      <Today />
    </Suspense>
  );
}

async function Today() {
  const data = await stageData();
  if (data === "onboarding") redirect("/onboarding");
  return <StageView data={data} />;
}

/** Stage's data, or "onboarding" before the first take. In the tab's prefetch (#88; lib/tabCache.ts). */
async function stageData(): Promise<StageData | "onboarding"> {
  "use cache: private";
  cacheLife(TAB_DATA_LIFE);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId ?? "").maybeSingle();
  const today = localDate(profile?.timezone);
  const data: StageData = { twister: twisterFor(today), focus: null, exercise: null, passedToday: null, nextPerformance: null };
  if (!userId) return data;

  const [focusRes, triesRes, performed, offered] = await Promise.all([
    supabase
      .from("focus_weeks")
      .select("metric, start_date, baseline_recording_id")
      .eq("user_id", userId)
      // A row saved before #116 can start on a later Monday: not yet.
      .lte("start_date", today)
      .order("start_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // The focus's 7 days always start within the last 7, so this covers them in the same trip.
    supabase
      .from("exercise_sessions")
      .select("exercise_id, local_date, passed, result, created_at")
      .eq("user_id", userId)
      .gte("local_date", addDays(today, -6)),
    // The last Performance in 7 days (scored or being scored): the rope says when the next opens.
    nextPerformanceOn(supabase, userId, today, profile?.timezone),
    inAppExercises(supabase),
  ]);

  const week = (focusRes.data as FocusWeek | null) ?? null;
  data.nextPerformance = performed;
  if (!week) {
    // No take at all yet: onboarding first (5 words, mic check, the baseline).
    const { count } = await supabase
      .from("recordings")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("kind", ["baseline", "daily", "performance"]);
    if (count === 0) return "onboarding";
    return data;
  }

  const exercise = offered[week.metric] ?? null;
  // Only this focus's days count: the old focus's tries don't carry over (#116).
  const period = focusPeriod(week.start_date.slice(0, 10), today);
  const attempts = ((triesRes.data ?? []) as (Attempt & { exercise_id: string })[]).filter(
    (a) => a.exercise_id === exercise?.id && a.local_date >= period.from,
  );

  // Where the focus's 7 days started: its score on the take that kept or picked it.
  // "Now": the focus metric on the newest scored take since, the same 0-10 scale as "started".
  // The graph is the exercise's own number instead (#116). Both reads go together, so Stage
  // waits for one round trip, not two (#88).
  const [start, { data: latest }] = await Promise.all([
    week.baseline_recording_id
      ? supabase.from("scores").select("score").eq("recording_id", week.baseline_recording_id).eq("metric", week.metric).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("recordings")
      .select("id")
      .eq("user_id", userId)
      .in("kind", ["baseline", "daily", "performance"])
      .eq("status", "done")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const now =
    latest && latest.id !== week.baseline_recording_id
      ? await supabase.from("scores").select("score").eq("recording_id", latest.id).eq("metric", week.metric).maybeSingle()
      : { data: null };

  const passed = attempts
    .filter((a) => a.local_date === today && a.passed)
    .sort((a, b) => (exerciseScore(b.result, b.passed) ?? 0) - (exerciseScore(a.result, a.passed) ?? 0))[0];

  data.exercise = exercise;
  data.passedToday = passed ? { figure: figureOf(passed.result) } : null;
  data.focus = {
    metric: week.metric,
    // Day N of the 7 from the Performance that kept or picked it (#116, #144). With no Performance since,
    // the focus carries on, 7 days at a time.
    day: period.day,
    startScore: (start.data?.score as number | null | undefined) ?? null,
    nowScore: (now.data?.score as number | null | undefined) ?? null,
    chart: measureDays(attempts, period.from, today),
  };
  return data;
}
