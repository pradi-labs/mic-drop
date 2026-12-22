import { cacheLife } from "next/cache";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StageView, type StageData } from "./StageView";
import { KeepClosed } from "@/components/stage/KeepClosed";
import { inAppExercises } from "@/lib/exercise/inApp";
import { figureOf } from "@/lib/exercise/model";
import { type FocusWeek, localDate } from "@/lib/home/model";
import { type Attempt, dayOfWeek, dayScores, exerciseScore, monday } from "@/lib/stage/model";
import { performedThisWeek } from "@/lib/stage/performed";
import { twisterFor } from "@/lib/stage/twisters";
import { createClient } from "@/lib/supabase/server";
import { TAB_DATA_LIFE } from "@/lib/tabCache";

// Stage (design v2): today's line, this week's focus and today's exercise, the focus metric day
// by day, and the rope for the weekly Performance. Weeks run Monday to Sunday.
export default function Stage() {
  return (
    <Suspense fallback={<KeepClosed><main className="flex-1" /></KeepClosed>}>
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
  const data: StageData = { twister: twisterFor(today), focus: null, exercise: null, passedToday: null, performanceDone: false };
  if (!userId) return data;

  const since = monday(today);
  const [focusRes, attemptsRes, performed, offered] = await Promise.all([
    supabase
      .from("focus_weeks")
      .select("metric, start_date, baseline_recording_id")
      .eq("user_id", userId)
      // Next week's focus is saved ahead, from this week's Performance (#83): not yet.
      .lte("start_date", today)
      .order("start_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("exercise_sessions")
      .select("exercise_id, local_date, passed, result, created_at")
      .eq("user_id", userId)
      .gte("local_date", since),
    // This week's Performance (scored or being scored): the rope shows it's done.
    performedThisWeek(supabase, userId, today, profile?.timezone),
    inAppExercises(supabase),
  ]);

  const week = (focusRes.data as FocusWeek | null) ?? null;
  data.performanceDone = performed;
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
  const attempts = ((attemptsRes.data ?? []) as (Attempt & { exercise_id: string })[]).filter(
    (a) => a.exercise_id === exercise?.id,
  );
  const days = dayScores(attempts, today);

  // Where the week started: the focus metric's score on the take that picked it.
  // "Now": the focus metric on the newest scored take since, the same 0-10 scale as "started".
  // Exercise scores (the graph) are a different scale, where any pass is 8 or more. Both reads
  // go together, so Stage waits for one round trip, not two (#88).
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
    // Day N of the Monday-to-Sunday focus week (#83). A week with no Performance carries the
    // focus on, so its row can be older than this Monday: the count is the weekday's.
    day: dayOfWeek(today),
    startScore: (start.data?.score as number | null | undefined) ?? null,
    nowScore: (now.data?.score as number | null | undefined) ?? null,
    days,
  };
  return data;
}
