import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { DashboardView } from "./DashboardView";
import { dashboardData, windowStart } from "@/lib/dashboard/load";
import type { ExerciseTake, ScoredTake } from "@/lib/dashboard/weekly";
import { localDate } from "@/lib/home/model";
import { buildRangeSessions, type RangeSessionRow } from "@/lib/range/history";
import type { Metric } from "@/lib/scorecard/model";
import { createClient } from "@/lib/supabase/server";
import { TAB_DATA_LIFE } from "@/lib/tabCache";

// Dashboard (design v2: Dash-Full, Dash-Early, Dash-Tapped): Strongest, the focus, the rest, then
// Overall. Once a Performance is in, built around the latest one (#96); before that, each metric's
// weekly average over the last 4 Monday-to-Sunday weeks.
export default function Dashboard() {
  return (
    <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
      <h1 className="pb-4 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Dashboard</h1>
      <Suspense fallback={<div className="min-h-[360px]" />}>
        <Progress />
      </Suspense>
    </main>
  );
}

async function Progress() {
  // In the tab's prefetch, so the Dashboard opens with its data (#88; lib/tabCache.ts).
  "use cache: private";
  cacheLife(TAB_DATA_LIFE);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase.from("profiles").select("timezone, created_at").eq("id", userId).maybeSingle();
  const tz = profile?.timezone;
  const today = localDate(tz);
  // A day early in UTC, so a take just after local midnight on the first Monday is included.
  const since = `${windowStart(today)}T00:00:00Z`;
  const sinceDay = windowStart(today);

  const [focusRes, nextRes, recRes, exRes, rangeRes] = await Promise.all([
    supabase
      .from("focus_weeks")
      .select("metric")
      .eq("user_id", userId)
      // Next week's focus is saved ahead, from this week's Performance (#83): not yet.
      .lte("start_date", today)
      .order("start_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Next week's, saved ahead by this week's Performance: the Weakest card says so (#96).
    supabase
      .from("focus_weeks")
      .select("metric")
      .eq("user_id", userId)
      .gt("start_date", today)
      .order("start_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("recordings")
      .select("id, kind, created_at, scores(metric, score, value, detail)")
      .eq("user_id", userId)
      .in("kind", ["baseline", "daily", "performance"])
      .eq("status", "done")
      .gte("created_at", new Date(Date.parse(since) - 86_400_000).toISOString()),
    supabase
      .from("exercise_sessions")
      .select("local_date, passed, result, exercises(metric)")
      .eq("user_id", userId)
      .gte("local_date", sinceDay),
    // Emotion range sessions (#70). Before #71's migration the table is missing: no card.
    supabase
      .from("emotion_sessions")
      .select("id, created_at, status, range_score, distinctness, result")
      .eq("user_id", userId)
      .eq("status", "done"),
  ]);

  type ScoreJoin = { metric: Metric; score: number | null; value: number | null; detail: Record<string, unknown> | null };
  const rows = (recRes.data ?? []) as { id: string; kind: string; created_at: string; scores: ScoreJoin[] }[];
  const takes: ScoredTake[] = rows
    .map((r) => ({ id: r.id, kind: r.kind, createdAt: r.created_at, scores: r.scores ?? [] }))
    .filter((t) => t.scores.some((s) => s.score != null));
  const exercises: ExerciseTake[] = (exRes.data ?? []).flatMap((e) => {
    const ex = e.exercises as { metric: Metric } | { metric: Metric }[] | null;
    const metric = Array.isArray(ex) ? ex[0]?.metric : ex?.metric;
    return metric ? [{ localDate: e.local_date as string, metric, result: e.result as Record<string, unknown> | null, passed: e.passed as boolean | null }] : [];
  });
  // The Tonality quote: from the latest Performance once there is one (#96), else the newest take.
  const newest = rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const quoteOf = (rs: typeof rows) => rs.flatMap((r) => r.scores ?? []).find((s) => s.metric === "tonality" && s.detail);
  const tonality = quoteOf(newest.filter((r) => r.kind === "performance").slice(0, 1)) ?? quoteOf(newest);

  return (
    <DashboardView
      data={dashboardData({
        today,
        tz,
        joinedDay: profile?.created_at ? localDate(tz, new Date(profile.created_at)) : today,
        focusMetric: (focusRes.data?.metric as Metric | undefined) ?? null,
        nextFocusMetric: (nextRes.data?.metric as Metric | undefined) ?? null,
        takes,
        exercises,
        tonalityDetail: tonality?.detail ?? null,
        rangeSessions: buildRangeSessions((rangeRes.data ?? []) as RangeSessionRow[], tz),
      })}
    />
  );
}
