import { Suspense } from "react";
import { ExerciseSkeleton } from "@/components/ScreenSkeletons";
import { createClient } from "@/lib/supabase/server";
import type { Emotion, Sentence } from "@/lib/range/model";
import { RangeScreen } from "./RangeScreen";

// Emotion range (#70): the tonality exercise. Full screen, no tab bar.
export default function RangePage() {
  return (
    <Suspense fallback={<ExerciseSkeleton />}>
      <WithBanks />
    </Suspense>
  );
}

async function WithBanks() {
  const supabase = await createClient();
  const [{ data: emotions }, { data: sentences }, { data: claims }] = await Promise.all([
    supabase.from("emotions").select("id, label, category, arousal, valence, cue"),
    supabase.from("emotion_sentences").select("id, text"),
    supabase.auth.getClaims(),
  ]);
  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", claims?.claims?.sub ?? "")
    .maybeSingle();
  const seed = newSeed();
  return (
    <RangeScreen
      emotions={((emotions ?? []) as Emotion[]).map((e) => ({ ...e, arousal: Number(e.arousal), valence: Number(e.valence) }))}
      sentences={(sentences ?? []) as Sentence[]}
      seed={seed}
      timeZone={profile?.timezone ?? null}
    />
  );
}

// Picked on the server, after the cookie read (so it isn't baked into a prerender), and passed
// down, so the server's render and the phone's agree on the trial.
function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}
