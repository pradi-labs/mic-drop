import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { StreakCard } from "@/components/StreakCard";
import { DEFAULT_TZ } from "@/lib/home/model";
import { createClient } from "@/lib/supabase/server";
import { TAB_DATA_LIFE } from "@/lib/tabCache";
import { cleanWords, currentZone, reminderTime } from "./model";
import { ProfileSkeleton } from "./ProfileSkeleton";
import { ProfileView } from "./ProfileView";

// Profile (#61, plan 2.1 and 2.2): your name, your 5 words, time zone, recordings on this
// device and sign out; the streak on top (design v2: the streak lives here only).
// Design: design/screens/Settings.html (Settings is Profile since #59).
export default function Profile() {
  return (
    <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
      <h1 className="pb-5 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Profile</h1>
      <Suspense fallback={<ProfileSkeleton />}>
        <WithProfile />
      </Suspense>
    </main>
  );
}

async function WithProfile() {
  // In the tab's prefetch, so Profile opens with its data (#88; lib/tabCache.ts).
  "use cache: private";
  cacheLife(TAB_DATA_LIFE);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const email = (claims?.claims?.email as string | undefined) ?? "";
  const [{ data: profile }, { data: streak }] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, five_words, timezone, reminder_time")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("streaks")
      .select("current_streak, longest_streak")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  return (
    <>
      <StreakCard current={streak?.current_streak ?? 0} longest={streak?.longest_streak ?? 0} />
      <ProfileView
        userId={userId}
        email={email}
        initial={{
          name: profile?.display_name ?? "",
          words: cleanWords(profile?.five_words as string[] | null),
          timezone: currentZone(profile?.timezone || DEFAULT_TZ), // a row may hold an old name
          reminder: reminderTime(profile?.reminder_time),
        }}
      />
    </>
  );
}
