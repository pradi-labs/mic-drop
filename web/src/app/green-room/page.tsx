import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { greenRoom, type RoomRow } from "@/lib/greenroom/lineup";
import { localDate } from "@/lib/home/model";
import type { Metric } from "@/lib/scorecard/model";
import { createClient } from "@/lib/supabase/server";
import { TAB_DATA_LIFE } from "@/lib/tabCache";
import { GreenRoomView } from "./GreenRoomView";

// Green Room (#82): every exercise in the library, by metric. Design v2 left it undesigned, so
// it follows the Dashboard's cards.
export default function GreenRoom() {
  return (
    <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
      <h1 className="pb-2 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Green Room</h1>
      <Suspense fallback={<div className="min-h-[360px]" />}>
        <Exercises />
      </Suspense>
    </main>
  );
}

async function Exercises() {
  // In the tab's prefetch, so the Green Room opens with its list (#88; lib/tabCache.ts).
  "use cache: private";
  cacheLife(TAB_DATA_LIFE);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const [{ data: rows }, { data: profile }] = await Promise.all([
    supabase.from("exercises").select("id, metric, title, instruction, duration_s, check_type, in_app, green_room"),
    supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
  ]);
  const { data: week } = await supabase
    .from("focus_weeks")
    .select("metric")
    .eq("user_id", userId)
    // Next week's focus is saved ahead, from this week's Performance (#83): not yet.
    .lte("start_date", localDate(profile?.timezone))
    .order("start_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return <GreenRoomView sections={greenRoom((rows ?? []) as RoomRow[], (week?.metric as Metric | undefined) ?? null)} />;
}
