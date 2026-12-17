import type { Exercise } from "@/lib/home/model";
import { FIX, type Metric } from "@/lib/scorecard/model";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

const COLUMNS = "id, metric, title, instruction, duration_s";

/**
 * The exercise the app offers for each metric (#58): the `exercises` rows with `in_app`. Stage's
 * "Today's exercise" and the scorecard's "Fix it" both open it.
 *
 * Until #58's migration adds `in_app`, that query errors, and the app keeps the five it checked
 * on Day 5 (FIX), so this can ship before #58 does.
 */
export async function inAppExercises(supabase: Client): Promise<Partial<Record<Metric, Exercise>>> {
  const offered = await supabase.from("exercises").select(COLUMNS).eq("in_app", true);
  const rows =
    !offered.error && offered.data?.length
      ? offered.data
      : (await supabase.from("exercises").select(COLUMNS).in("id", Object.values(FIX).map((f) => f.id))).data;
  const byMetric: Partial<Record<Metric, Exercise>> = {};
  for (const row of (rows ?? []) as Exercise[]) byMetric[row.metric] ??= row;
  return byMetric;
}
