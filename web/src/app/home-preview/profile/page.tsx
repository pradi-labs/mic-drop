import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import { ProfileSkeleton } from "@/app/profile/ProfileSkeleton";
import { cleanWords } from "@/app/profile/model";
import { ProfileView } from "@/app/profile/ProfileView";
import { StreakCard } from "@/components/StreakCard";
import { TabBarView } from "@/components/TabBar";
import type { PushState } from "@/lib/push";

// Development and Vercel previews only (lib/previews.ts): Profile with example values (#61). Changes pretend to save.
// /home-preview/profile?state=filled (default) | empty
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

const DEVICES: PushState[] = ["ready", "ask", "blocked", "install", "unsupported"];

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  if (params.state === "loading") return <ProfileSkeleton />;
  const empty = params.state === "empty";
  const reminder = typeof params.reminder === "string" ? params.reminder : null;
  return (
    <>
      {/* A Saturday: Tuesday was missed, and today is done. */}
      <StreakCard
        current={empty ? 0 : 4}
        longest={empty ? 0 : 14}
        today="2026-12-26"
        practised={empty ? [] : ["2026-12-21", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]}
      />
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
