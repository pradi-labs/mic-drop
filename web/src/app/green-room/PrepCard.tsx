"use client";

import Link from "next/link";
import { countdown, daysTo, phoneToday, planFor, whenText } from "@/lib/greenroom/prep";
import { useTalk } from "@/lib/greenroom/useTalk";

/** "Big talk coming up?", or the countdown once one is planned (#136). */
export function PrepCard({ userId }: { userId: string }) {
  const { talk } = useTalk(userId);
  const today = talk ? phoneToday() : "";
  const left = talk ? daysTo(talk, today) : -1;
  const planned = talk && left >= 0 ? talk : null;
  const next = planned ? planFor(planned, today)[0] : null;
  return (
    <Link
      href="/green-room/prep"
      className="relative flex flex-col gap-2.5 overflow-hidden rounded-[18px] p-[18px] text-cream"
      style={{ background: "linear-gradient(135deg, var(--room-dark), var(--room) 60%, var(--room-light))" }}
    >
      <span aria-hidden="true" className="absolute -right-[30px] -top-[30px] size-[140px] rounded-full" style={{ background: "radial-gradient(circle, rgba(255,226,160,0.35), rgba(255,226,160,0) 70%)" }} />
      <span className="text-[10.5px] font-medium uppercase leading-none tracking-[0.12em] text-footlight">{planned ? `Rehearsal prep · ${countdown(left)}` : "Rehearsal prep"}</span>
      <span className="font-display text-[22px] font-medium leading-[1.15] break-words">{planned ? planned.title : "Big talk coming up?"}</span>
      <span className="text-[13.5px] leading-[1.45] text-cream/85">
        {planned
          ? `${whenText(planned.when)}. ${next && next.day === today ? "Today" : "Next"}: ${next?.title}.`
          : "Tell us what and when. We build a warm-up and a run-through plan, counting down to the day."}
      </span>
      <span className="inline-flex h-[38px] items-center gap-1.5 self-start rounded-full bg-cream px-4 text-[13px] font-medium leading-none text-ink">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
          <path d="M8 3v4M16 3v4M3.5 10h17" />
        </svg>
        {planned ? "See my plan" : "Plan my prep"}
      </span>
    </Link>
  );
}
