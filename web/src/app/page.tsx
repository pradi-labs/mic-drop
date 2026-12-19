import { Suspense } from "react";
import { HomeView, RecordCard, type HomeData } from "./HomeView";
import { LastTake } from "./LastTake";
import { inAppExercises } from "@/lib/exercise/inApp";
import { addDays, type FocusWeek, focusDay, localDate, type Session, WEEK_DAYS } from "@/lib/home/model";
import { createClient } from "@/lib/supabase/server";

// Stage (#59, was Home #42): this week's focus and today's exercise, then the daily take. The
// streak is on Dashboard and sign out on Profile. Design: design/screens/Home-Today.html
export default function Stage() {
  return (
    <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
      <header className="flex h-11 items-center">
        <span className="font-display text-xl font-semibold leading-none tracking-[-0.01em]">Mic Drop</span>
      </header>
      <Suspense fallback={<div className="min-h-[360px]" />}>
        <Today />
      </Suspense>
      <LastTake />
    </main>
  );
}

async function Today() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  const email = (claims?.claims?.email as string | undefined) ?? "";
  if (!userId) return <Greeting name={email.split("@")[0]} />;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, timezone")
    .eq("id", userId)
    .maybeSingle();
  const today = localDate(profile?.timezone);
  // Back far enough for a focus week that started up to 6 days ago.
  const since = addDays(today, -(WEEK_DAYS - 1));

  const [focusRes, sessionsRes, takesRes] = await Promise.all([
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
      .select("exercise_id, local_date, passed, result")
      .eq("user_id", userId)
      .gte("local_date", since),
    supabase.from("recordings").select("id", { count: "exact", head: true }).eq("user_id", userId).in("kind", ["baseline", "daily", "performance"]),
  ]);

  const sessions = (sessionsRes.data ?? []) as Session[];
  const latest = (focusRes.data as FocusWeek | null) ?? null;
  const day = focusDay(latest, today);
  const focusWeek = day ? latest : null;

  let focus: HomeData["focus"] = null;
  let exercise: HomeData["exercise"] = null;
  if (focusWeek && day) {
    const [offered, startRes, latestRes] = await Promise.all([
      inAppExercises(supabase),
      focusWeek.baseline_recording_id
        ? supabase
            .from("scores")
            .select("score")
            .eq("recording_id", focusWeek.baseline_recording_id)
            .eq("metric", focusWeek.metric)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("scores")
        .select("score")
        .eq("user_id", userId)
        .eq("metric", focusWeek.metric)
        .not("score", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    exercise = offered[focusWeek.metric] ?? null;
    focus = {
      metric: focusWeek.metric,
      day,
      startScore: (startRes.data?.score as number | null | undefined) ?? null,
      latestScore: (latestRes.data?.score as number | null | undefined) ?? null,
    };
  }

  const passedToday =
    sessions.find((s) => s.passed && s.local_date === today && s.exercise_id === exercise?.id) ?? null;
  const data: HomeData = {
    focus,
    exercise,
    passedToday,
  };
  return (
    <>
      <Greeting name={profile?.display_name || email.split("@")[0]} />
      <HomeView data={data} />
      <RecordCard first={(takesRes.count ?? 0) === 0} />
    </>
  );
}

function Greeting({ name }: { name: string }) {
  return (
    <div className="py-5">
      <p className="font-voice text-[26px] italic leading-[1.25]">Hey {name}.</p>
    </div>
  );
}
