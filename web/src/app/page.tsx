import { Suspense } from "react";
import { HomeView, RecordCard, type HomeData } from "./HomeView";
import { LastTake } from "./LastTake";
import {
  addDays,
  type Exercise,
  type FocusWeek,
  focusDay,
  localDate,
  type Session,
  type Streak,
  streakText,
  TODAYS_EXERCISE,
  WEEK_DAYS,
  weekDates,
  weekDots,
} from "@/lib/home/model";
import { createClient } from "@/lib/supabase/server";

// Home (#42): the streak, this week's focus and today's exercise, then the daily take.
// Design: design/screens/Home-Today.html
export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-[104px]">
      <header className="-mr-2.5 flex items-center justify-between">
        <span className="font-display text-xl font-semibold leading-none tracking-[-0.01em]">Mic Drop</span>
        <form action="/auth/signout" method="post">
          <button type="submit" className="h-11 px-2.5 text-[13px] text-ink-2 underline">
            Sign out
          </button>
        </form>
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
  const week = weekDates(today);
  // Back far enough for both this week's dots and a focus week that started up to 6 days ago.
  const since = [week[0], addDays(today, -(WEEK_DAYS - 1))].sort()[0];

  const [streakRes, focusRes, sessionsRes, takesRes] = await Promise.all([
    supabase.from("streaks").select("current_streak, longest_streak, last_done").eq("user_id", userId).maybeSingle(),
    supabase
      .from("focus_weeks")
      .select("metric, start_date, baseline_recording_id")
      .eq("user_id", userId)
      .order("start_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("exercise_sessions")
      .select("exercise_id, local_date, passed, result")
      .eq("user_id", userId)
      .gte("local_date", since),
    supabase.from("recordings").select("id", { count: "exact", head: true }).eq("user_id", userId).in("kind", ["baseline", "daily"]),
  ]);

  const sessions = (sessionsRes.data ?? []) as Session[];
  const done = new Set(sessions.filter((s) => s.passed).map((s) => s.local_date));
  const latest = (focusRes.data as FocusWeek | null) ?? null;
  const day = focusDay(latest, today);
  const focusWeek = day ? latest : null;

  let focus: HomeData["focus"] = null;
  let exercise: Exercise | null = null;
  if (focusWeek && day) {
    const [exerciseRes, startRes, latestRes] = await Promise.all([
      supabase
        .from("exercises")
        .select("id, metric, title, instruction, duration_s")
        .eq("id", TODAYS_EXERCISE[focusWeek.metric])
        .maybeSingle(),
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
    exercise = (exerciseRes.data as Exercise | null) ?? null;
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
    streak: streakText((streakRes.data as Streak | null) ?? null, done.has(today)),
    dots: weekDots(today, done),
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
