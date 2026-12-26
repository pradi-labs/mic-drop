import { fail, forward } from "@/lib/analysis/service";
import { createClient } from "@/lib/supabase/server";

// POST /api/script/mark {phrases: string[]}
// How to say one part of a script (docs/prd-marked-script.md). Checks who's signed in and
// that they have markings left, then forwards to the analysis service, which asks the AI. Nothing is saved here: the browser saves
// the marks with the script.

// Two models at worst, 20 s each. Room for a cold start.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { phrases?: unknown } | null;
  const phrases = body?.phrases;
  if (!Array.isArray(phrases) || !phrases.length || !phrases.every((p) => typeof p === "string")) {
    return fail(400, "phrases must be a list of text");
  }
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return fail(401, "You're signed out. Sign in again.");
  // The free AI allowance is shared by everyone, and with Tonality's scores.
  const { data: allowed, error } = await supabase.rpc("claim_script_marking");
  if (error) {
    console.error("claim_script_marking", error.message);
    return fail(503, "Couldn't check your limit.");
  }
  if (!allowed) return fail(429, "That's all your markings for now.");
  return forward("/script/mark", { phrases }, (maxDuration - 5) * 1000);
}
