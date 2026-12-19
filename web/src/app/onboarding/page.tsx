import { Suspense } from "react";
import { cleanWords } from "@/app/profile/model";
import { createClient } from "@/lib/supabase/server";
import { Onboarding } from "./Onboarding";

// Onboarding after sign-in (design v2: Onb-2 … Onb-4, Onb-3b), then the baseline take on Record
// (Onb-5) and its first scorecard (Onb-6b). Stage sends anyone with no takes here.
export default function OnboardingPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithProfile />
    </Suspense>
  );
}

async function WithProfile() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const { data: profile } = await supabase.from("profiles").select("display_name, five_words").eq("id", userId).maybeSingle();
  const words = cleanWords(profile?.five_words as string[] | null);
  return (
    <Onboarding
      userId={userId}
      name={(profile?.display_name ?? "").trim().split(/\s+/)[0] ?? ""}
      words={words}
      // Words already chosen (back from the home screen, or a second device): start at the mic.
      start={words.length > 0 ? "mic" : "words"}
    />
  );
}
