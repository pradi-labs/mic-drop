import { addDays, localDate } from "@/lib/home/model";
import { monday } from "./model";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Whether this week's Performance is taken: a `performance` take since Monday that is scored or
 * still being scored. One that failed or was never analysed doesn't use up the week, so a new
 * take is still allowed. Stage's rope and the Performance page both ask this.
 *
 * The week starts at the user's own Monday midnight: the query reads from a day early in UTC,
 * and each take's local date decides.
 */
export async function performedThisWeek(
  supabase: Supabase,
  userId: string,
  today: string,
  tz: string | null | undefined,
): Promise<boolean> {
  const since = monday(today);
  const { data } = await supabase
    .from("recordings")
    .select("created_at")
    .eq("user_id", userId)
    .eq("kind", "performance")
    .in("status", ["done", "processing"])
    .gte("created_at", `${addDays(since, -1)}T00:00:00Z`);
  return (data ?? []).some((r) => localDate(tz, new Date(r.created_at as string)) >= since);
}
