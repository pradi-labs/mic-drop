import type { ReactNode } from "react";
import { Eyebrow, Measured } from "./Badge";
import { ScoreBars } from "./ScoreBars";

// The weakest metric, expanded in place (design v2): coral border and bars, the plain number
// big, one serif line, and one action. Coral text is the 4.8:1 shade; the word "Weakest" says
// it too, so colour is never the only sign.

export function WeakestCard({
  name,
  eyebrow = "Weakest",
  score,
  number,
  unit,
  line,
  action,
  children,
}: {
  name: string;
  eyebrow?: string;
  score: number;
  number?: string; // "1.9"
  unit?: string; // "semitones of variation"
  line: string; // the serif line, always next to the number
  action?: ReactNode;
  children?: ReactNode; // Tonality's notes, a pitch line, the thumbs
}) {
  return (
    <section aria-label={`${name}, your weakest`} className="-mx-1 my-1 flex flex-col gap-3 rounded-2xl border border-coral bg-card p-[18px]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <Eyebrow tone="coral">{eyebrow}</Eyebrow>
          <h2 className="font-display text-xl font-medium leading-[1.1]">{name}</h2>
        </div>
        <ScoreBars score={score} tone="coral" label={name} outOf />
      </div>
      {number && (
        <p className="flex flex-wrap items-baseline gap-2">
          <span className="tabular font-display text-[40px] font-medium leading-none tracking-[-0.02em]">{number}</span>
          {unit && (
            <span className="text-sm leading-[1.3] text-ink-2">
              {unit} · <Measured />
            </span>
          )}
        </p>
      )}
      {children}
      <p className="font-voice text-xl italic leading-[1.2]">{line}</p>
      {action}
    </section>
  );
}
