import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { type ComponentProps, Suspense } from "react";
import { ProfileSkeleton } from "@/app/profile/ProfileSkeleton";
import { cleanWords } from "@/app/profile/model";
import { ProfileView } from "@/app/profile/ProfileView";
import { StreakCard } from "@/components/StreakCard";
import { TabBarView } from "@/components/TabBar";
import { addDays } from "@/lib/home/model";
import type { PushState } from "@/lib/push";

// Development and Vercel previews only (lib/previews.ts): Profile with example values (#61). Changes pretend to save.
// /home-preview/profile?state=filled (default) | empty
// &streak=monday (a Monday, not practised yet) | done | new (day one) | lapsed | newyear; default monday
// &words=kind,bold (up to five; default warm, clear, calm, confident, funny)
// &reminder=20:00 (on) and &device=ask (default) | ready | blocked | install | unsupported
export default function Preview(props: PageProps<"/home-preview/profile">) {
  if (previewsOff()) notFound();
  return (
    <>
      <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
        <h1 className="pb-5 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Profile</h1>
        <Suspense fallback={null}>
          <WithState searchParams={props.searchParams} />
        </Suspense>
      </main>
      <TabBarView current="/profile" />
    </>
  );
}

/** `n` days in a row, the last one `to`. */
const run = (to: string, n: number) => Array.from({ length: n }, (_, i) => addDays(to, -i));

// 28 Dec 2026 is a Monday.
const STREAKS: Record<string, ComponentProps<typeof StreakCard>> = {
  monday: { current: 9, longest: 14, today: "2026-12-28", practised: [...run("2026-12-27", 9), ...run("2026-12-16", 14)] },
  done: { current: 10, longest: 14, today: "2026-12-28", practised: [...run("2026-12-28", 10), ...run("2026-12-16", 14)] },
  new: { current: 1, longest: 1, today: "2026-12-28", practised: ["2026-12-28"] },
  lapsed: { current: 0, longest: 14, today: "2026-12-28", practised: run("2026-12-25", 14) },
  newyear: { current: 100, longest: 100, today: "2027-01-03", practised: run("2027-01-02", 100) },
  empty: { current: 0, longest: 0, today: "2026-12-28", practised: [] },
};

const DEVICES: PushState[] = ["ready", "ask", "blocked", "install", "unsupported"];

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  if (params.state === "loading") return <ProfileSkeleton />;
  const empty = params.state === "empty";
  const reminder = typeof params.reminder === "string" ? params.reminder : null;
  return (
    <>
      <StreakCard {...(STREAKS[empty ? "empty" : String(params.streak)] ?? STREAKS.monday)} />
      <ProfileView
        preview
        previewDevice={DEVICES.find((d) => d === params.device)}
        userId="preview"
        email="prashasti@example.com"
        initial={
          empty
            ? { name: "", words: [], timezone: "Asia/Kolkata", reminder }
            : { name: "Prashasti", words: typeof params.words === "string" ? cleanWords(params.words.split(",")) : ["warm", "clear", "calm", "confident", "funny"], timezone: "Asia/Kolkata", reminder }
        }
      />
    </>
  );
}
