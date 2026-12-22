"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CLOSING_MS } from "@/lib/stage/motion";

// The rope lever (design v2): a gold rope from the top edge with a tassel and the vertical
// label "Pull · performance". A real button: tap it, press Enter or Space, or drag it down.
// Once a performance is done it turns grey, reads "Next on Thu" and is disabled until that day,
// 7 days on (#116). The rope follows your finger while dragging; under reduced motion it doesn't.
// The cord runs on above the screen's edge, so pulling brings more of it down, as a real rope
// does, and no gap ever opens over it. Only `transform` moves, so it stays smooth (#119).

const PULL_PX = 40; // a drag this far down starts the Performance
const MAX_PX = 70;
const CORD_PX = 150; // the cord at rest, from the screen's top edge to the tassel
const ABOVE_PX = 270; // more cord above the edge: enough for the full pull, whole 9 px twists
const CLOSING_PX = 190; // how far down it's pulled while the curtains close

export function RopeLever({
  next,
  href = "/performance",
  onPull,
  closing = false,
  returning = false,
}: {
  next: string | null; // the day the next Performance opens, while it's still to come
  href?: string;
  // Instead of navigating: Stage plays the closing curtains first (PerformanceRope).
  onPull?: () => void;
  // While the curtains close: the rope goes on down from where you let go, then fades.
  closing?: boolean;
  // While they open again: it fades in with Stage, not at once on the closed curtains.
  returning?: boolean;
}) {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const done = next != null;
  const drag = useRef<{ y: number; moved: boolean } | null>(null);

  function go() {
    if (done) return;
    if (onPull) onPull();
    else router.push(href);
  }

  const light = done ? "#B9B4BE" : "var(--gold)";
  const dark = done ? "#8A8590" : "var(--gold-dark)";

  return (
    <button
      type="button"
      disabled={done}
      aria-label={next ? `Performance done · next on ${dayName(next, "long")}` : "Pull for this week’s performance"}
      onClick={() => {
        // A drag already decided on pointer up; a tap or the keyboard lands here.
        if (drag.current?.moved) return;
        go();
      }}
      onPointerDown={(e) => {
        if (done) return;
        drag.current = { y: e.clientY, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const dy = Math.max(0, Math.min(MAX_PX, e.clientY - drag.current.y));
        if (dy > 6) drag.current.moved = true;
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPull(dy);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (d?.moved && e.clientY - d.y >= PULL_PX) go();
        setPull(0);
        // Let the click that follows see `moved`, then forget the drag.
        setTimeout(() => (drag.current = null), 0);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setPull(0);
      }}
      className="absolute top-0 right-1.5 z-30 flex w-11 touch-none flex-col items-center disabled:cursor-default"
    >
      <span
        className={`flex flex-col items-center motion-reduce:transition-none! ${returning ? "rope-back" : ""}`}
        style={{
          transform: `translateY(${closing ? CLOSING_PX : pull}px)`,
          opacity: closing ? 0 : 1,
          // Follows the finger exactly while dragging; springs back when let go short of a pull.
          transition: closing
            ? `transform ${CLOSING_MS}ms cubic-bezier(0.4, 0, 0.2, 1), opacity ${CLOSING_MS * 0.4}ms linear ${CLOSING_MS * 0.4}ms`
            : pull
              ? "none"
              : "transform var(--dur) var(--ease)",
        }}
      >
        <span
          aria-hidden="true"
          className="w-[3px] shrink-0 rounded-[2px]"
          style={{
            height: CORD_PX + ABOVE_PX,
            marginTop: -ABOVE_PX,
            background: `repeating-linear-gradient(180deg, ${light} 0 6px, ${dark} 6px 9px)`,
          }}
        />
        <span
          aria-hidden="true"
          className="-mt-0.5 flex h-[30px] w-[22px] shrink-0 items-end justify-center rounded-t-[11px] rounded-b-md"
          style={{ background: `linear-gradient(180deg, ${light}, ${dark})` }}
        >
          <span className="-mb-2.5 h-3 w-3.5" style={{ background: `repeating-linear-gradient(90deg, ${light} 0 2px, transparent 2px 3px)` }} />
        </span>
        <span aria-hidden="true" className="mt-[18px] text-[10px] font-semibold uppercase leading-none tracking-[0.14em] text-ink-2 [writing-mode:vertical-rl]">
          {next ? `Next on ${dayName(next, "short")}` : "Pull · performance"}
        </span>
      </span>
    </button>
  );
}

/** "Thu", or "Thursday 31 December", for a YYYY-MM-DD day. */
function dayName(day: string, style: "short" | "long"): string {
  const d = new Date(`${day}T00:00:00Z`);
  return style === "short"
    ? d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })
    : d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}
