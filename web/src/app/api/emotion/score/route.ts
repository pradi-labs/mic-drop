import { fail, forward } from "@/lib/analysis/service";
import { createClient } from "@/lib/supabase/server";

// POST /api/emotion/score {session_id}
// Scores an Emotion range session, or returns its saved score: for Retry when the judge was
// out of quota or the last take's run ended before scoring. Checks who's signed in and that the
// session is theirs, then forwards to the analysis service (see lib/analysis/service.ts).

// One judge call (two at worst, 8 s each) plus a few database reads. Room for a cold start.
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { session_id?: unknown } | null;
  const sessionId = body?.session_id;
  if (typeof sessionId !== "string" || !UUID.test(sessionId)) {
    return fail(400, "session_id must be a uuid");
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return fail(401, "You're signed out. Sign in again.");

  // Row security only returns the user's own sessions, so "not found" covers "not yours".
  const { data: session, error } = await supabase
    .from("emotion_sessions")
    .select("id")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) return fail(500, "Couldn't look up the session.");
  if (!session) return fail(404, "Session not found.");

  return forward("/emotion/score", { session_id: sessionId }, (maxDuration - 5) * 1000);
}
