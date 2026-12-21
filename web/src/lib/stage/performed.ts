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
 * and each take's local date decides. `exceptId` leaves one take out: a set being sent again
 * isn't in its own way.
 */
export async function performedThisWeek(
  supabase: Supabase,
  userId: string,
  today: string,
  tz: string | null | undefined,
  exceptId?: string,
): Promise<boolean> {
  const since = monday(today);
  const { data, error } = await supabase
    .from("recordings")
    .select("id, created_at")
    .eq("user_id", userId)
    .eq("kind", "performance")
    .in("status", ["done", "processing"])
    .gte("created_at", `${addDays(since, -1)}T00:00:00Z`);
  if (error && exceptId) throw error; // sending again must know; the screens carry on without
  return (data ?? []).some((r) => r.id !== exceptId && localDate(tz, new Date(r.created_at as string)) >= since);
}

/**
 * The kind a saved Performance is sent again as. It's still the week's set if it was recorded
 * this week and no other set has been taken since. Otherwise it goes as practice, so a set
 * recorded offline on Sunday can't use up the new week, and a week never gets a second one.
 */
export async function kindForOldSet(supabase: Supabase, take: { id: string; recordedAt: string }): Promise<"performance" | "daily"> {
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return "performance"; // signed out: the upload stops there and says so
  const { data: profile, error } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  if (error) throw error;
  const tz = profile?.timezone;
  const today = localDate(tz);
  if (localDate(tz, new Date(take.recordedAt)) < monday(today)) return "daily";
  return (await performedThisWeek(supabase, userId, today, tz, take.id)) ? "daily" : "performance";
}
