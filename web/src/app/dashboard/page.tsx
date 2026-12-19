import { Suspense } from "react";
import { DashboardView } from "./DashboardView";
import {
  buildTakes,
  focusWeekRows,
  inRange,
  metricRows,
  parseRange,
  type ScoreRowLite,
  series,
  type TakeRow,
} from "@/lib/dashboard/model";
import { type FocusWeek, localDate, type Streak, weekDates, weekDots } from "@/lib/home/model";
import { buildRangeSessions, rangeSummary, type RangeSessionRow, sessionsInRange } from "@/lib/range/history";
import { createClient } from "@/lib/supabase/server";

// Dashboard (#60, plan 2.1): the streak, this week's focus, each metric over time, past focus
// weeks and past takes. Design: design/screens/Progress.html (Progress is Dashboard since #59).
export default function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  return (
    <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
      <h1 className="pb-4 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Dashboard</h1>
      <Suspense fallback={<div className="min-h-[360px]" />}>
        <Progress searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Progress({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const range = parseRange((await searchParams).range);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  const tz = profile?.timezone;
  const today = localDate(tz);

  // Everything, then filtered here: two users, a take a day, so a few hundred rows at most.
  const [streakRes, sessionsRes, weeksRes, takesRes, scoresRes, rangeRes] = await Promise.all([
    supabase.from("streaks").select("current_streak, longest_streak, last_done").eq("user_id", userId).maybeSingle(),
    supabase
      .from("exercise_sessions")
      .select("local_date")
      .eq("user_id", userId)
      .eq("passed", true)
      .gte("local_date", weekDates(today)[0]),
    supabase
      .from("focus_weeks")
      .select("metric, start_date, baseline_recording_id")
      .eq("user_id", userId)
      // Next week's focus is saved ahead, from this week's Performance (#83): not yet.
      .lte("start_date", today)
      .order("start_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("recordings")
      .select("id, created_at, prompts(text)")
      .eq("user_id", userId)
      .in("kind", ["baseline", "daily", "performance"])
      .eq("status", "done")
      .order("created_at", { ascending: false }),
    supabase.from("scores").select("recording_id, metric, score").eq("user_id", userId).not("score", "is", null),
    supabase
      .from("emotion_sessions")
      .select("id, created_at, status, range_score, distinctness, result")
      .eq("user_id", userId)
      .eq("status", "done"),
  ]);

  const recordings: TakeRow[] = (takesRes.data ?? []).map((r) => {
    const p = r.prompts as { text: string } | { text: string }[] | null;
    return { id: r.id, created_at: r.created_at, prompt: (Array.isArray(p) ? p[0]?.text : p?.text) ?? null };
  });
  const takes = buildTakes(recordings, (scoresRes.data ?? []) as ScoreRowLite[], tz);
  const shown = inRange(takes, range, today);
  const weeks = focusWeekRows((weeksRes.data ?? []) as FocusWeek[], takes, today);
  // One focus week a day at most (#41), so the newest is the running one if any is.
  const focus = weeks[0]?.day != null ? weeks[0] : null;
  const streak = streakRes.data as Streak | null;
  // Before #71's migration the table is missing and this errors: then there's simply no section.
  const allRange = buildRangeSessions((rangeRes.data ?? []) as RangeSessionRow[], tz);
  const rangeShown = sessionsInRange(allRange, range, today);
  const done = new Set((sessionsRes.data ?? []).map((s) => s.local_date as string));

  return (
    <DashboardView
      data={{
        range,
        streak: { current: streak?.current_streak ?? 0, longest: streak?.longest_streak ?? 0 },
        dots: weekDots(today, done),
        focus,
        focusPoints: focus ? series(shown, focus.metric) : [],
        metrics: metricRows(shown),
        weeks,
        takes: shown,
        anyTakes: takes.length > 0,
        rangeSessions: { shown: rangeShown, summary: rangeSummary(rangeShown), any: allRange.length > 0 },
      }}
    />
  );
}
