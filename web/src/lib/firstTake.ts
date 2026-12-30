import type { SupabaseClient } from "@supabase/supabase-js";

/** The takes that end onboarding: any speaking take, but not an exercise's. */
export const SPEAKING = ["baseline", "daily", "performance"];

/** How many speaking takes this person has sent. Null when it couldn't be read. */
export async function speakingTakes(supabase: SupabaseClient, userId: string): Promise<number | null> {
  const { count } = await supabase.from("recordings").select("id", { count: "exact", head: true }).eq("user_id", userId).in("kind", SPEAKING);
  return count;
}

/**
 * Where signing in goes: straight to onboarding before the first take, so nobody new sees Stage's
 * loading shapes first. Stage when it can't tell: it sends new people on itself.
 */
export async function afterSignIn(supabase: SupabaseClient, userId: string | undefined): Promise<"/" | "/onboarding"> {
  return userId && (await speakingTakes(supabase, userId)) === 0 ? "/onboarding" : "/";
}
