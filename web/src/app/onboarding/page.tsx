import { Suspense } from "react";
import { cleanWords } from "@/app/profile/model";
import { LogoScreen } from "@/components/LogoScreen";
import { speakingTakes } from "@/lib/firstTake";
import { createClient } from "@/lib/supabase/server";
import { Onboarding } from "./Onboarding";
import { ToStage } from "./ToStage";

// Onboarding after sign-in (your name, the three foundations, then design v2: Onb-2 … Onb-4, Onb-3b), then the baseline take on Record
// (Onb-5) and its first scorecard (Onb-6b). Stage sends anyone with no takes here.
export default function OnboardingPage() {
  return (
    <Suspense fallback={<LogoScreen />}>
      <WithProfile />
    </Suspense>
  );
}

async function WithProfile() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const [{ data: profile }, takes] = await Promise.all([
    supabase.from("profiles").select("display_name, five_words").eq("id", userId).maybeSingle(),
    speakingTakes(supabase, userId),
  ]);
  if (takes) return <ToStage />;
  const words = cleanWords(profile?.five_words as string[] | null);
  // A new account is named after its email address (handle_new_user), so that isn't a name they gave.
  const saved = (profile?.display_name ?? "").trim();
  const emailName = String(claims.claims.email ?? "").split("@")[0];
  const name = saved === emailName ? "" : saved;
  return (
    <Onboarding
      userId={userId}
      name={name}
      words={words}
      // Pick up where they left off (back from the home screen, or a second device).
      start={!name ? "name" : words.length > 0 ? "mic" : "how"}
    />
  );
}
