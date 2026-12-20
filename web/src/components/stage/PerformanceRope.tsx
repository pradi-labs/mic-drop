"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { ClosedCurtains, Valance } from "./Scene";
import { RopeLever } from "./RopeLever";
import { CURTAIN_KEY } from "@/lib/stage/curtainHandoff";
import { CLOSING_MS, easeInOut, useProgress } from "@/lib/stage/motion";

// Stage's half of the Performance sequence. Pulling the rope plays the closing (Perf-1): the rope
// stretches, curtains slide in from the sides to meet, the valance drops, Stage fades. Then the
// Performance opens on closed curtains. Back from it, the same plays in reverse.
export function PerformanceRope({ done, href = "/performance" }: { done: boolean; href?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "closing" | "reopening">("idle");

  // Each time Stage shows: back from the Performance, start closed, then open; otherwise idle.
  // Before paint, so there's no flash. Next keeps Stage alive (hidden) while the Performance is
  // open and runs this again when it shows: without the reset, the last pull's "closing" would
  // replay and send you straight back to the Performance (#94).
  useLayoutEffect(() => {
    let back = false;
    try {
      back = !!sessionStorage.getItem(CURTAIN_KEY);
      sessionStorage.removeItem(CURTAIN_KEY);
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a read of the hand-off as Stage shows
    setMode(back ? "reopening" : "idle");
  }, []);

  const t = useProgress(mode === "idle" ? null : mode, CLOSING_MS, () => {
    if (mode === "closing") router.push(href);
    else setMode("idle");
  });
  const shut = mode === "closing" ? easeInOut(t) : mode === "reopening" ? 1 - easeInOut(t) : 0;

  return (
    <>
      <RopeLever
        done={done}
        stretch={mode === "closing" ? shut : 0}
        onPull={() => {
          router.prefetch(href);
          setMode("closing");
        }}
      />
      {shut > 0 && (
        <div aria-hidden="true" className="pointer-events-auto absolute inset-0 z-20">
          <div className="absolute inset-0" style={{ opacity: shut, background: "linear-gradient(180deg, var(--stage-wall), var(--stage-wall-2))" }} />
          <ClosedCurtains share={shut} floor={26} />
          <Valance open={false} drop={shut} />
        </div>
      )}
    </>
  );
}
