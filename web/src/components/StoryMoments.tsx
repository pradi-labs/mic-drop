"use client";

import { useState } from "react";
import type { StoryLine } from "@/lib/exercise/rush";

const LANDED = "bg-up-tint text-up shadow-[inset_0_-2px_0_var(--color-up)]";
const MISSED = "bg-warn-tint text-ink shadow-[inset_0_-2px_0_var(--color-warn-line)]";

/**
 * Rush and Land, your own story (#143): what you said, with the big moments marked. Green is one
 * you slowed down for, yellow one to slow down for next time. Tap one to see why it matters.
 */
export function StoryMoments({ lines }: { lines: StoryLine[] }) {
  // Opens on the first one to work on, so what a tap does shows without being told.
  const firstMissed = lines.findIndex((l) => l.moment && !l.moment.landed);
  const [open, setOpen] = useState(firstMissed >= 0 ? firstMissed : lines.findIndex((l) => l.moment));
  const missed = firstMissed >= 0;
  const landed = lines.some((l) => l.moment?.landed);
  return (
    <section className="flex flex-col gap-3" aria-label="Your story">
      <div className="flex flex-col items-start gap-2 text-[13px] leading-[1.4]">
        {landed && <span className={`rounded-[3px] px-1 ${LANDED}`}>You slowed down here</span>}
        {missed && <span className={`rounded-[3px] px-1 ${MISSED}`}>Slow down here next time</span>}
      </div>
      <div className="font-voice text-[19px] leading-[1.55]">
        {lines.map((l, i) => {
          if (!l.moment) return <span key={i}>{l.text} </span>;
          const { landed: ok, slowerPct, why } = l.moment;
          const toggle = () => setOpen(open === i ? -1 : i);
          return (
            <span key={i}>
              {/* Not a <button>: that can't wrap across lines like the words around it. */}
              <span
                role="button"
                tabIndex={0}
                aria-expanded={open === i}
                onClick={toggle}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  toggle();
                }}
                className={`cursor-pointer rounded-[3px] box-decoration-clone px-0.5 ${ok ? LANDED : MISSED}`}
              >
                <span className="sr-only">{ok ? "You slowed down here: " : "Slow down here next time: "}</span>
                {l.text}
              </span>{" "}
              {open === i && (
                <span className="my-2 block rounded-[14px] border border-line bg-card px-4 py-3 font-sans text-[14px] leading-[1.45]">
                  <span className="tabular block font-medium">{paceWords(slowerPct)}</span>
                  <span className="block text-ink-2">{why}</span>
                </span>
              )}
            </span>
          );
        })}
      </div>
    </section>
  );
}

function paceWords(slowerPct: number): string {
  if (slowerPct > 0) return `${slowerPct}% slower than the rest`;
  return slowerPct < 0 ? `${-slowerPct}% faster than the rest` : "The same pace as the rest";
}
