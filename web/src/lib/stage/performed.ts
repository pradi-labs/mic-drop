import { monday } from "./model";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Whether this week's Performance is taken: a `performance` take since Monday that is scored or
 * still being scored. One that failed or was never analysed doesn't use up the week, so a new
 * take is still allowed. Stage's rope and the Performance page both ask this.
 */
export async function performedThisWeek(supabase: Supabase, userId: string, today: string): Promise<boolean> {
  const { count } = await supabase
    .from("recordings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", "performance")
    .in("status", ["done", "processing"])
    .gte("created_at", `${monday(today)}T00:00:00`);
  return (count ?? 0) > 0;
}
