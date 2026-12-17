import { Suspense } from "react";
import { StreakRow } from "@/app/HomeView";
import { localDate, type Streak, streakText, weekDates, weekDots } from "@/lib/home/model";
import { createClient } from "@/lib/supabase/server";

// Dashboard (#59, plan 2.1): progress. For now the streak and this week's dots, moved here from
// Stage. Focus weeks, each metric over time and past takes come in #60.
export default function Dashboard() {
  return (
    <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
      <h1 className="pb-5 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Dashboard</h1>
      <Suspense fallback={<div className="min-h-[96px]" />}>
        <StreakSection />
      </Suspense>
    </main>
  );
}

async function StreakSection() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  const today = localDate(profile?.timezone);
  const [streakRes, sessionsRes] = await Promise.all([
    supabase.from("streaks").select("current_streak, longest_streak, last_done").eq("user_id", userId).maybeSingle(),
    supabase
      .from("exercise_sessions")
      .select("local_date")
      .eq("user_id", userId)
      .eq("passed", true)
      .gte("local_date", weekDates(today)[0]),
  ]);
  const done = new Set((sessionsRes.data ?? []).map((s) => s.local_date as string));
  return (
    <StreakRow
      streak={streakText((streakRes.data as Streak | null) ?? null, done.has(today))}
      dots={weekDots(today, done)}
    />
  );
}
