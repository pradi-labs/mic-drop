import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { STREAK_HISTORY_DAYS, StreakCard } from "@/components/StreakCard";
import { addDays, DEFAULT_TZ, localDate } from "@/lib/home/model";
import { createClient } from "@/lib/supabase/server";
import { TAB_DATA_LIFE } from "@/lib/tabCache";
import { cleanWords, currentZone, reminderTime } from "./model";
import { ProfileSkeleton } from "./ProfileSkeleton";
import { ProfileView } from "./ProfileView";

// Profile (#61, #142): the streak (design v2: it lives here only), the reminder, your name, your
// 5 words, then settings: recordings on this device, time zone, how it works and sign out.
// Layout: design/DESIGN.md, Profile.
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
  const [{ data: profile }, { data: streak }, { data: passes }] = await Promise.all([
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
    // The days with a pass, for the streak's days. One more than they show, for any time zone.
    supabase
      .from("exercise_sessions")
      .select("local_date")
      .eq("user_id", userId)
      .eq("passed", true)
      .gte("local_date", addDays(new Date().toISOString().slice(0, 10), -STREAK_HISTORY_DAYS))
      .order("local_date", { ascending: false }),
  ]);
  return (
    <>
      <StreakCard current={streak?.current_streak ?? 0} longest={streak?.longest_streak ?? 0} today={localDate(profile?.timezone)} practised={(passes ?? []).map((p) => String(p.local_date).slice(0, 10))} />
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
