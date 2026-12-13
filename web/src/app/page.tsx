import Link from "next/link";
import { Suspense } from "react";
import { MicIcon } from "@/components/MicIcon";
import { LastTake } from "./LastTake";
import { createClient } from "@/lib/supabase/server";

// Home: for now a way into Record. Streak, focus and exercise cards arrive later in the week.
// Design: design/screens/Home-Today.html
export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-[104px]">
      <header className="-mr-2.5 flex items-center justify-between">
        <span className="font-display text-xl font-semibold leading-none tracking-[-0.01em]">
          Mic Drop
        </span>
        <form action="/auth/signout" method="post">
          <button type="submit" className="h-11 px-2.5 text-[13px] text-ink-2 underline">
            Sign out
          </button>
        </form>
      </header>
      <Suspense fallback={<div className="h-[66px]" />}>
        <Greeting />
      </Suspense>
      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-2">Today</p>
          <h2 className="mt-2 font-display text-xl font-medium">Your first take</h2>
          <p className="mt-1.5 text-[15px] leading-normal text-ink-2">
            Talk for a minute or two on a prompt. Scores arrive once analysis is switched on.
          </p>
        </div>
        <Link
          href="/record"
          className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-spotlight text-[15px] font-medium text-ink"
        >
          <MicIcon size={20} />
          Record
        </Link>
      </section>
      <LastTake />
    </main>
  );
}

async function Greeting() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  const email = (data?.claims?.email as string | undefined) ?? "";
  let name = email.split("@")[0];
  if (userId) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle();
    if (profile?.display_name) name = profile.display_name;
  }
  return (
    <div className="py-5">
      <p className="font-voice text-[26px] italic leading-[1.25]">Hey {name}.</p>
    </div>
  );
}
