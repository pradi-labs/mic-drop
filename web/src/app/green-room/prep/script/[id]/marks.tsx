"use client";

import { useEffect, useRef } from "react";
import { type Cue, cueBlocked, CUES, isMarked, type Phrase, toggleCue } from "@/lib/greenroom/script";

// How a script looks with its marks (docs/prd-marked-script.md). Pitch and pace are symbols above
// the start of the phrase, volume is the size of the words, and a pause is two bars after it.
// Symbols: Tabler Icons (MIT).

const PATHS: Record<Exclude<Cue, "louder" | "quieter"> | "pause", string> = {
  pitch_up: "M3 17l6-6 4 4 8-8M14 7h7v7",
  pitch_down: "M3 7l6 6 4-4 8 8M21 10v7h-7",
  faster: "M7 7l5 5-5 5M13 7l5 5-5 5",
  slower: "M7 8l-4 4 4 4M17 8l4 4-4 4M3 12h18",
  pause: "M8.5 5v14M15.5 5v14",
};

function Symbol({ of, size = 20 }: { of: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={of === "pause" ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden="true">
      <path d={PATHS[of]} />
    </svg>
  );
}

const name = (cue: Cue) => CUES.find((c) => c.id === cue)?.name ?? cue;

/** "Slower, quieter, then pause", for screen readers and the panel. */
function inWords(p: Phrase): string {
  const cues = p.cues.map(name).join(", ");
  return p.pause ? (cues ? `${cues}, then pause` : "Pause after") : cues;
}

const SIZE = { louder: "text-[25px] font-medium", quieter: "text-[15px]", plain: "text-[19px]" };
const sizeOf = (p: Phrase) => SIZE[p.cues.includes("louder") ? "louder" : p.cues.includes("quieter") ? "quieter" : "plain"];

export function MarkedPhrase({ phrase: p, open, disabled, onOpen }: { phrase: Phrase; open: boolean; disabled: boolean; onOpen: () => void }) {
  // The panel covers the bottom of the screen: keep the phrase being changed above it.
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const symbols = p.cues.filter((c): c is keyof typeof PATHS & Cue => c in PATHS);
  return (
    <li ref={row} className={`scroll-mt-12 scroll-mb-[385px] ${p.end ? "pb-5" : ""}`}>
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        onClick={onOpen}
        className={`-mx-2.5 flex min-h-11 w-[calc(100%+20px)] flex-col justify-center rounded-xl px-2.5 py-1.5 text-left ${open ? "bg-muted" : ""}`}
      >
        {symbols.length > 0 && (
          <span className="flex gap-2 pb-0.5">
            {symbols.map((c) => (
              <Symbol key={c} of={c} />
            ))}
          </span>
        )}
        <span className={`leading-[1.45] break-words ${sizeOf(p)}`}>
          <span className={p.cues.length ? "underline decoration-2 underline-offset-[6px]" : ""}>{p.text}</span>
          {p.pause && (
            <span className="ml-2 inline-block align-[-3px]">
              <Symbol of="pause" />
            </span>
          )}
        </span>
        {isMarked(p) && <span className="sr-only">{`. ${inWords(p)}`}</span>}
      </button>
    </li>
  );
}

export function CueKey({ open, onToggle }: { open: boolean; onToggle: (open: boolean) => void }) {
  return (
    <div className="mt-2 rounded-2xl border border-line bg-card px-4">
      <button type="button" aria-expanded={open} onClick={() => onToggle(!open)} className="flex min-h-11 w-full items-center justify-between text-[13px] font-medium">
        What the marks mean
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={open ? "rotate-180" : ""} aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-3 pt-1 pb-4 text-[13px] leading-[1.2]">
          {(["pitch_up", "pitch_down", "faster", "slower"] as const).map((c) => (
            <li key={c} className="flex items-center gap-2.5">
              <Symbol of={c} />
              {name(c)}
            </li>
          ))}
          <li className="text-[19px] font-medium leading-[20px]">Louder</li>
          <li className="text-[12px] leading-[20px]">Quieter</li>
          <li className="col-span-2 flex items-center gap-2.5">
            <Symbol of="pause" />
            Pause for a second
          </li>
        </ul>
      )}
    </div>
  );
}

/** Tapped phrase: why it's marked, and every cue to put on or take off. */
export function CuePanel({ phrase: p, last, onChange, onClose }: { phrase: Phrase; last: boolean; onChange: (p: Phrase) => void; onClose: () => void }) {
  const blocked = [...new Set(CUES.map((c) => cueBlocked(p, c.id)).filter(Boolean))];
  const chip = (on: boolean) => `flex h-11 items-center justify-center gap-2 rounded-full border px-3 text-sm font-medium disabled:opacity-40 ${on ? "border-ink bg-ink text-on-ink" : "border-line-strong bg-card"}`;
  return (
    <section aria-label="Change this phrase" className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-[430px] flex-col gap-3 rounded-t-3xl border border-line bg-paper px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(28,26,32,0.08)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-medium leading-[1.2]">{inWords(p) || "No marks"}</h2>
        <button type="button" onClick={onClose} className="-mr-2 min-h-11 px-2 text-[13px] font-medium underline underline-offset-[3px]">
          Done
        </button>
      </div>
      {p.why && <p className="-mt-1.5 text-[15px] leading-[1.4] text-ink-2">{p.why}</p>}
      <div className="grid grid-cols-2 gap-2">
        {CUES.map((c) => {
          const on = p.cues.includes(c.id);
          return (
            <button key={c.id} type="button" aria-pressed={on} disabled={!!cueBlocked(p, c.id)} onClick={() => onChange(toggleCue(p, c.id))} className={chip(on)}>
              {c.id in PATHS && <Symbol of={c.id as keyof typeof PATHS} size={18} />}
              <span className={c.id === "louder" ? "text-[17px]" : c.id === "quieter" ? "text-xs" : ""}>{c.name}</span>
            </button>
          );
        })}
        {!last && (
          <button type="button" aria-pressed={p.pause} onClick={() => onChange({ ...p, pause: !p.pause, why: null })} className={`col-span-2 ${chip(p.pause)}`}>
            <Symbol of="pause" size={18} />
            Pause after
          </button>
        )}
      </div>
      {blocked.length > 0 && <p className="text-[13px] leading-[1.35] text-ink-2">{blocked.join(" ")}</p>}
    </section>
  );
}
