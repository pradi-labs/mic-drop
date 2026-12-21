import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PerformanceScreen, type Prompt } from "./PerformanceScreen";
import { ClosedStage } from "./ClosedStage";
import { localDate } from "@/lib/home/model";
import { addDays } from "@/lib/home/model";
import { performedThisWeek } from "@/lib/stage/performed";
import { freshFirst, weekNumber } from "@/lib/stage/week";
import { createClient } from "@/lib/supabase/server";

// The weekly Performance (design v2, Perf-2 to Perf-6). Full screen, no tab bar.
// Saved as a `performance` take (#83): its weakest metric becomes next week's focus.
// One a week: once this week's is scored (or being scored), the page opens the Dashboard instead.
export default function Performance() {
  return (
    <Suspense fallback={<ClosedStage />}>
      <WithSet />
    </Suspense>
  );
}

async function WithSet() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub ?? "";
  const { data: profile } = await supabase.from("profiles").select("display_name, timezone, created_at").eq("id", userId).maybeSingle();
  const today = localDate(profile?.timezone);
  const joined = profile?.created_at ? localDate(profile.timezone, new Date(profile.created_at)) : today;

  const [performed, { data: prompts }, { data: recent }] = await Promise.all([
    performedThisWeek(supabase, userId, today, profile?.timezone),
    supabase.from("prompts").select("id, text"),
    // Prompts from the last 4 weeks of sets: offered last, so they don't come round again soon.
    supabase
      .from("recordings")
      .select("prompt_id")
      .eq("user_id", userId)
      .in("kind", ["daily", "performance"]) // before #83 a set was saved as `daily`
      .gte("created_at", `${addDays(today, -28)}T00:00:00`)
      .not("prompt_id", "is", null),
  ]);
  if (performed) redirect("/dashboard");
  const list: Prompt[] = freshFirst(prompts ?? [], new Set((recent ?? []).map((r) => r.prompt_id as string)));
  if (list.length === 0) list.push({ id: "", text: "Tell me about yourself." });

  const name = profile?.display_name?.trim().split(/\s+/)[0] || "You";
  return <PerformanceScreen name={name} week={weekNumber(joined, today)} prompts={list} />;
}
