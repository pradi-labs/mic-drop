import { fail, forward } from "@/lib/analysis/service";
import { createClient } from "@/lib/supabase/server";

// POST /api/analyze {recording_id}
// Checks who's signed in and that the recording is theirs, then forwards to the analysis
// service (see lib/analysis/service.ts).

// Analysis of a 2-minute clip should take under 30 s (plan, verify). Leave room for a cold start.
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { recording_id?: unknown } | null;
  const recordingId = body?.recording_id;
  if (typeof recordingId !== "string" || !UUID.test(recordingId)) {
    return fail(400, "recording_id must be a uuid");
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return fail(401, "You're signed out. Sign in again.");

  // Row security only returns the user's own recordings, so "not found" covers "not yours".
  const { data: rec, error } = await supabase
    .from("recordings")
    .select("id, status")
    .eq("id", recordingId)
    .maybeSingle();
  if (error) return fail(500, "Couldn't look up the recording.");
  if (!rec) return fail(404, "Recording not found.");

  return forward("/analyze", { recording_id: recordingId }, (maxDuration - 5) * 1000);
}
