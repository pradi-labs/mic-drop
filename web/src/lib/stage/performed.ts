import { addDays, localDate } from "@/lib/home/model";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Days from one Performance to the next (#116): the same as a focus runs. */
export const PERFORMANCE_GAP_DAYS = 7;

/**
 * The day the next Performance opens, while it's still to come, else null (#116). It opens 7
 * days after the last `performance` take that is scored or still being scored: perform on a
 * Thursday, and the next opens the following Thursday. One that failed or was never analysed
 * doesn't count, so a new take is still allowed. Stage's rope, the Performance page and
 * "Send it again" all ask this.
 *
 * Days are the user's own: the query reads a day further back in UTC, and each take's local
 * date decides. `exceptId` leaves one take out: a set being sent again isn't in its own way.
 */
export async function nextPerformanceOn(
  supabase: Supabase,
  userId: string,
  today: string,
  tz: string | null | undefined,
  exceptId?: string,
): Promise<string | null> {
  const from = addDays(today, 1 - PERFORMANCE_GAP_DAYS);
  const { data, error } = await supabase
    .from("recordings")
    .select("id, created_at")
    .eq("user_id", userId)
    .eq("kind", "performance")
    .in("status", ["done", "processing"])
    .gte("created_at", `${addDays(from, -1)}T00:00:00Z`);
  if (error && exceptId) throw error; // sending again must know; the screens carry on without
  const last = (data ?? [])
    .filter((r) => r.id !== exceptId)
    .map((r) => localDate(tz, new Date(r.created_at as string)))
    .filter((d) => d >= from)
    .sort()
    .at(-1);
  return last ? addDays(last, PERFORMANCE_GAP_DAYS) : null;
}

/**
 * The kind a saved Performance is sent again as. It's still a set if it was recorded in the
 * last 7 days and no other set has been taken in that time. Otherwise it goes as practice, so
 * an old set recorded offline can't pick the focus now, and no 7 days get a second one.
 */
export async function kindForOldSet(supabase: Supabase, take: { id: string; recordedAt: string }): Promise<"performance" | "daily"> {
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return "performance"; // signed out: the upload stops there and says so
  const { data: profile, error } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  if (error) throw error;
  const tz = profile?.timezone;
  const today = localDate(tz);
  if (localDate(tz, new Date(take.recordedAt)) < addDays(today, 1 - PERFORMANCE_GAP_DAYS)) return "daily";
  return (await nextPerformanceOn(supabase, userId, today, tz, take.id)) ? "daily" : "performance";
}
