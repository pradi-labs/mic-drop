"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ClapperIcon } from "@/components/ClapperIcon";
import { STREAK_HOLD_MS } from "@/lib/stage/motion";

// After today's first pass (#79): a clapperboard that snaps shut (#156) and the streak under it, then
// back to Stage on its own, or sooner on a tap. The streak shows only here and on Profile. The motion
// is CSS (.clapper-stick, .clapper-sparks, .streak-in in globals.css); under reduced motion it's just
// there, same hold.
export function StreakMoment({ days, home = "/" }: { days: number; home?: string }) {
  const router = useRouter();

  useEffect(() => {
    router.prefetch(home);
    const id = setTimeout(() => router.replace(home), STREAK_HOLD_MS);
    return () => clearTimeout(id);
  }, [router, home]);

  return (
    <main className="flex min-h-dvh flex-col">
      <button
        type="button"
        onClick={() => router.replace(home)}
        aria-label={`Passed. ${days}-day streak. Back to Stage`}
        className="flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-16"
      >
        <span className="flex size-24 items-center justify-center rounded-full bg-warn-tint" aria-hidden="true">
          <ClapperIcon size={56} snap />
        </span>
        <span className="streak-in flex flex-col items-center gap-2">
          <span className="tabular font-display text-[32px] font-medium leading-none tracking-[-0.01em]">
            {days}-day streak
          </span>
          <span className="text-[15px] leading-[1.4] text-ink-2">{days === 1 ? "Day one. Same time tomorrow?" : "Done for today. See you tomorrow."}</span>
        </span>
      </button>
      <p role="status" className="sr-only">
        Passed. {days}-day streak.
      </p>
    </main>
  );
}
