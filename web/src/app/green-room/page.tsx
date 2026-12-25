import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { focusWeek, greenRoom, type Play, type RoomRow } from "@/lib/greenroom/lineup";
import { localDate } from "@/lib/home/model";
import type { Metric } from "@/lib/scorecard/model";
import { twisterFor } from "@/lib/stage/twisters";
import { createClient } from "@/lib/supabase/server";
import { TAB_DATA_LIFE } from "@/lib/tabCache";
import { GreenRoomSkeleton } from "./GreenRoomSkeleton";
import { GreenRoomView } from "./GreenRoomView";

// Green Room (#82, #136): the twister of the day, this week's focus and every game.
export default function GreenRoom() {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<GreenRoomSkeleton />}>
        <Games />
      </Suspense>
    </main>
  );
}

async function Games() {
  // In the tab's prefetch, so the Green Room opens with its list (#88; lib/tabCache.ts).
  "use cache: private";
  cacheLife(TAB_DATA_LIFE);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const [{ data: rows }, { data: profile }, { data: plays, count }] = await Promise.all([
    supabase.from("exercises").select("id, metric, title, instruction, duration_s, check_type, in_app, green_room"),
    supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
    // Newest first, so if there are ever more than one page of them, the streak is still right.
    supabase
      .from("exercise_sessions")
      .select("exercise_id, local_date, passed, result, created_at", { count: "exact" })
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
  ]);
  const day = localDate(profile?.timezone);
  const { data: weeks } = await supabase
    .from("focus_weeks")
    .select("metric, start_date")
    .eq("user_id", userId)
    // The focus now: a Performance's starts the day it's taken (#116).
    .lte("start_date", day)
    .order("start_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(52);
  const focus = (weeks?.[0]?.metric as Metric | undefined) ?? null;
  return (
    <GreenRoomView
      data={{
        userId,
        room: greenRoom((rows ?? []) as RoomRow[], focus, (plays ?? []) as Play[], day),
        day,
        twister: twisterFor(day),
        played: count ?? plays?.length ?? 0,
        week: focusWeek(weeks ?? []),
      }}
    />
  );
}
