"use client";

import { useSearchParams } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { talkTake } from "@/lib/greenroom/prep";

/**
 * Back while Record loads: to the rehearsal plan when it was opened from there (`?talk=...`), as on the loaded screen.
 * Always a full page load: it can't tell yet whether this is the first take.
 */
export function RecordBack() {
  return <BackLink prefetch={false} reload href={talkTake(useSearchParams().get("talk") ?? undefined) ? "/green-room/prep" : "/"} />;
}
