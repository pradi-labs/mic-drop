import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { RecordScreen } from "./RecordScreen";

// Record: speak for 60 to 120 s. ui-spec → Core screens → Record.
// Design: design/screens/Record-Ready, Record-Recording, Record-Stopped, Record-TooShort,
// Edge-MicBlocked; Onb-5-Baseline for the first take.
export default function RecordPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithPrompts />
    </Suspense>
  );
}

async function WithPrompts() {
  const supabase = await createClient();
  const [{ data }, { count }] = await Promise.all([
    supabase.from("prompts").select("id, text").order("id"),
    // No scored take yet: this one is the baseline (the end of onboarding). A failed first take
    // doesn't count, so its redo is still the first take; one still being scored does.
    supabase.from("recordings").select("id", { count: "exact", head: true }).in("kind", ["baseline", "daily", "performance"]).in("status", ["done", "processing"]),
  ]);
  // Shuffle per request (after the cookie read, so it isn't baked into a prerender).
  // "New prompt" walks through this order on the client.
  const prompts = shuffled(data ?? []);
  if (prompts.length === 0) prompts.push({ id: "", text: "Tell me about yourself." });
  return <RecordScreen prompts={prompts} baseline={count === 0} />;
}

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
