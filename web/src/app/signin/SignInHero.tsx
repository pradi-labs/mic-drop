"use client";

import { useSearchParams } from "next/navigation";
import { MicIcon } from "@/components/MicIcon";

// The top of sign-in (Onb-1), or Edge-LinkExpired when the email's link was too old. The form
// below sends a fresh one either way.
export function SignInHero() {
  if (useSearchParams().get("error") === "expired") {
    return (
      <div className="flex flex-col gap-3.5">
        <span className="flex size-14 items-center justify-center rounded-full border border-line bg-card">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2.5" />
            <path d="M3.5 7l8.5 6 8.5-6" />
          </svg>
        </span>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">That link has expired.</h1>
        {/* The design says 15 minutes; Supabase's sign-in emails last an hour. */}
        <p className="text-[15px] leading-normal text-ink-2">Sign-in links last an hour. Here’s a fresh one, on the house.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex items-center gap-2.5">
        <span className="flex size-11 items-center justify-center rounded-full bg-spotlight">
          <MicIcon size={30} color="#1C1A20" />
        </span>
        <span className="font-display text-[22px] font-semibold leading-none tracking-[-0.01em]">Mic Drop</span>
      </div>
      <h1 className="font-display text-[36px] font-medium leading-[1.15] tracking-[-0.01em]">A fitness tracker for your voice.</h1>
      <p className="text-[15px] leading-normal text-ink-2">One short exercise a day. One performance a week. Fix one thing at a time.</p>
    </div>
  );
}
