"use client";

import { useSearchParams } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { talkTake } from "@/lib/greenroom/prep";

/** Back while Record loads: to the rehearsal plan when it was opened from there (`?talk=...`), as on the loaded screen. */
export function RecordBack() {
  return <BackLink prefetch={false} href={talkTake(useSearchParams().get("talk") ?? undefined) ? "/green-room/prep" : "/"} />;
}
