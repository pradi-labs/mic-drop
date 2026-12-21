"use client";

import { useSyncExternalStore } from "react";
import { MicIcon } from "@/components/MicIcon";
import { MARK_RADIUS, MARK_SIZE } from "@/components/AppMark";
import { ClosedStage } from "./performance/ClosedStage";
import { CURTAIN_KEY } from "@/lib/stage/curtainHandoff";

// Shown while a page waits for the server (the first open of the day is a cold start). Same
// mark, size and place as the iPhone launch image, so the open is one calm screen, not a cut.
// Leaving the Performance, the curtains are closed until Stage opens them: then this keeps them
// closed instead of flashing the mark in between.
export default function Loading() {
  const curtains = useSyncExternalStore(noop, handingOff, () => false);
  if (curtains)
    return (
      <div role="status" aria-label="Loading" className="fixed inset-0 z-50">
        <ClosedStage />
      </div>
    );
  return (
    <div
      role="status"
      aria-label="Loading"
      className="fixed inset-0 flex items-center justify-center bg-paper"
    >
      <div
        className="flex items-center justify-center bg-spotlight motion-safe:animate-[breathe_1.6s_ease-in-out_infinite]"
        style={{
          width: MARK_SIZE,
          height: MARK_SIZE,
          borderRadius: MARK_RADIUS,
        }}
      >
        <MicIcon size={MARK_SIZE * 0.55} color="var(--color-ink)" />
      </div>
    </div>
  );
}

const noop = () => () => {};

function handingOff(): boolean {
  try {
    return !!sessionStorage.getItem(CURTAIN_KEY);
  } catch {
    return false;
  }
}
