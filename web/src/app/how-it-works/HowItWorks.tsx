"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BackLink } from "@/components/BackLink";
import { FoundationsNext, FoundationsPart, PARTS } from "@/components/Foundations";
import { useFromTop } from "@/components/useFromTop";

/** Onboarding's three screens again, from Profile. Back goes to the screen before, then to `home`. */
export function HowItWorks({ home = "/profile" }: { home?: string }) {
  const router = useRouter();
  const [part, setPart] = useState(0);
  // Next keeps this page in memory after you leave, so go back to the first screen for next time.
  useEffect(() => () => setPart(0), []);
  useFromTop(part);
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <header className="-ml-3.5 flex items-center">
        {part === 0 ? (
          <BackLink href={home} />
        ) : (
          <button type="button" aria-label="Back" onClick={() => setPart(part - 1)} className="flex size-11 items-center justify-center rounded-full">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        )}
      </header>
      <div key={part} className="flex flex-col pt-3">
        <FoundationsPart part={part} />
      </div>
      <div className="min-h-6 flex-1" />
      <FoundationsNext part={part} onNext={() => (part < PARTS - 1 ? setPart(part + 1) : router.push(home))} />
    </main>
  );
}
