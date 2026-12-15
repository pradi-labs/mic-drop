import { createClient } from "@/lib/supabase/server";

// POST /api/analyze {recording_id}
// The browser never calls the analysis service directly. This route checks who's signed in and
// that the recording is theirs, then forwards the request with the service's secret token, so
// neither the token nor the service's address reaches the browser. Plan 1.3, step 4.
//
// Server env (never NEXT_PUBLIC_):
//   ANALYSIS_URL    the analysis service, https://mic-drop-analysis.vercel.app
//   ANALYSIS_TOKEN  shared secret the service checks
//   HF_TOKEN        optional, unused now: for a host that wants its own token in Authorization

// Analysis of a 2-minute clip should take under 30 s (plan, verify). Leave room for a cold start.
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}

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

  const base = process.env.ANALYSIS_URL?.replace(/\/+$/, "");
  const token = process.env.ANALYSIS_TOKEN;
  if (!base || !token) return fail(503, "Scoring isn't switched on yet.");

  // A private Space wants the Hugging Face token in Authorization, so our own secret goes in
  // X-Analysis-Token; without HF_TOKEN it goes in Authorization (the service accepts both).
  const hfToken = process.env.HF_TOKEN;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (hfToken) {
    headers.Authorization = `Bearer ${hfToken}`;
    headers["X-Analysis-Token"] = token;
  } else {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${base}/analyze`, {
      method: "POST",
      headers,
      body: JSON.stringify({ recording_id: recordingId }),
      signal: AbortSignal.timeout((maxDuration - 5) * 1000),
      cache: "no-store",
    });
  } catch (e) {
    const timedOut = (e as Error)?.name === "TimeoutError";
    return fail(timedOut ? 504 : 502, timedOut ? "Analysis took too long." : "Couldn't reach the analysis service.");
  }

  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // e.g. a Hugging Face HTML page while the Space is asleep or building
  }
  if (!res.ok) {
    if (res.status === 501) return fail(501, "Scoring isn't switched on yet.");
    if (res.status === 401 || res.status === 403) {
      // Our token, not the user's sign-in: a 401 here would wrongly say "you're signed out".
      console.error("analysis service refused our token", res.status);
      return fail(502, "The analysis service refused the request.");
    }
    // Keep the service's own status, so the app can tell "not set up" (503), "gone" (410),
    // "not found" (404) and "can't read it" (422) apart without guessing from the words.
    // Anything that isn't a clean 4xx/5xx (an HTML page from a sleeping host) becomes a 502.
    const detail = (json as { detail?: unknown } | null)?.detail;
    const status = res.status >= 400 && res.status <= 599 && json ? res.status : 502;
    return fail(status, typeof detail === "string" ? detail : `Analysis failed (${res.status}).`);
  }
  return Response.json(json ?? {}, { status: 200 });
}
