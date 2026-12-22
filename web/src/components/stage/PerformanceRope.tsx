"use client";

import { useRouter } from "next/navigation";
import { type CSSProperties, useLayoutEffect, useState } from "react";
import { ClosedCurtains, Valance } from "./Scene";
import { RopeLever } from "./RopeLever";
import { CURTAIN_KEY, ropePulled, ropeReset } from "@/lib/stage/curtainHandoff";
import { CLOSING_MS } from "@/lib/stage/motion";

// Stage's half of the Performance sequence. Pulling the rope plays the closing (Perf-1): the rope
// stretches, curtains slide in from the sides to meet, the valance drops, Stage fades. Then the
// Performance opens on closed curtains. Back from it, the same plays in reverse.
// The motion is CSS (globals.css, "Stage's curtains") on transform and opacity only, and the
// curtains wait off screen, already drawn: the Performance starts loading on the same pull, and a
// frame-by-frame animation here froze and then jumped while it did (#119).
export function PerformanceRope({ next, href = "/performance" }: { next: string | null; href?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "closing" | "reopening">("idle");

  // Each time Stage shows: back from the Performance, start closed, then open; otherwise idle.
  // Before paint, so there's no flash. Next keeps Stage alive (hidden) while the Performance is
  // open and runs this again when it shows: without the reset, the last pull's "closing" would
  // replay and send you straight back to the Performance (#94).
  useLayoutEffect(() => {
    let back = false;
    ropeReset();
    try {
      back = !!sessionStorage.getItem(CURTAIN_KEY);
      sessionStorage.removeItem(CURTAIN_KEY);
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a read of the hand-off as Stage shows
    setMode(back ? "reopening" : "idle");
  }, []);

  return (
    <>
      <RopeLever
        next={next}
        closing={mode === "closing"}
        returning={mode === "reopening"}
        onPull={() => {
          router.prefetch(href);
          ropePulled();
          setMode("closing");
        }}
      />
      {/* Fixed to the whole screen, over the tab bar too: the Performance has no bar, so one left
          showing would vanish as it opens. As wide as the app's column (layout.tsx). */}
      <div
        aria-hidden="true"
        data-curtains={mode}
        className={`fixed inset-0 z-20 mx-auto max-w-[480px] overflow-hidden ${mode === "idle" ? "pointer-events-none" : "pointer-events-auto"}`}
        style={{ "--closing": `${CLOSING_MS}ms` } as CSSProperties}
        onAnimationEnd={(e) => {
          // Everything ends together; the left panel speaks for all of it.
          if ((e.target as HTMLElement).dataset.panel !== "left") return;
          if (mode === "closing") router.push(href);
          else setMode("idle");
        }}
      >
        <div data-wall className="absolute inset-0" style={{ background: "linear-gradient(180deg, var(--stage-wall), var(--stage-wall-2))" }} />
        <ClosedCurtains />
        <div data-valance className="absolute inset-x-0 top-0 z-[6]">
          <Valance />
        </div>
      </div>
    </>
  );
}
