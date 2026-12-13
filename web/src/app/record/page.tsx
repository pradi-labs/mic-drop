import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { RecordScreen } from "./RecordScreen";

// Record: speak for 60 to 120 s. ui-spec → Core screens → Record.
// Design: design/screens/Record-Ready, Record-Recording, Record-Stopped, Record-TooShort,
// Edge-MicBlocked.
export default function RecordPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithPrompts />
    </Suspense>
  );
}

async function WithPrompts() {
  const supabase = await createClient();
  const { data } = await supabase.from("prompts").select("id, text").order("id");
  // Shuffle per request (after the cookie read, so it isn't baked into a prerender).
  // "New prompt" walks through this order on the client.
  const prompts = shuffled(data ?? []);
  if (prompts.length === 0) prompts.push({ id: "", text: "Tell me about yourself." });
  return <RecordScreen prompts={prompts} />;
}

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
