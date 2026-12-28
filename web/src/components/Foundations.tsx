"use client";

import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/Button";
import { LABEL, type Metric } from "@/lib/scorecard/model";

// What speaking well takes, in three short screens: the three foundations, what you say, how you
// say it. Plain words only: it's the first time anyone meets the five vocal foundations.
// In onboarding after your name (Onboarding.tsx), and again from Profile (HowItWorks.tsx).

export const PARTS = 3;

export function FoundationsPart({ part }: { part: number }) {
  if (part === 0) return <Three />;
  if (part === 1) return <WhatYouSay />;
  return <HowYouSayIt />;
}

function Title({ children }: { children: ReactNode }) {
  return <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em] text-balance">{children}</h1>;
}

// ---------- 1. The three foundations ----------

function Three() {
  return (
    <>
      <Title>Good communication has three foundations</Title>
      <ul className="mt-6 border-b border-line">
        <Foundation
          later
          name="Body language"
          text="What people see: how you stand, move and look at them."
          icon={
            <g strokeDasharray="1 6">
              <circle cx="36" cy="15" r="8" />
              <path d="M36 25v22M36 31L18 22M36 31l18 10M36 47L26 66M36 47l10 19" />
            </g>
          }
        />
        <Foundation
          name="What you say"
          text="Your words. We help you drop the ones you don’t need."
          icon={
            <>
              <path d="M14 12h44a6 6 0 0 1 6 6v26a6 6 0 0 1-6 6H32L20 61V50h-6a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z" />
              <path d="M20 25h32M20 37h20" />
            </>
          }
        />
        <Foundation
          name="How you say it"
          text="Your voice. We help you make it worth listening to."
          icon={<path d="M9 32v8M18 24v24M27 12v48M36 27v18M45 18v36M54 28v16M63 33v6" />}
        />
      </ul>
    </>
  );
}

function Foundation({ name, text, icon, later = false }: { name: string; text: string; icon: ReactNode; later?: boolean }) {
  return (
    <li className={`flex items-center gap-5 border-t border-line py-6 ${later ? "text-ink-2" : ""}`}>
      <svg width="72" height="72" viewBox="0 0 72 72" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
        {icon}
      </svg>
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 className="font-display text-xl font-medium leading-[1.2]">{name}</h2>
        <p className="text-[15px] leading-[1.45] text-ink-2">{text}</p>
        {later && <span className="mt-1 self-start rounded-full border border-line-strong px-2.5 py-[5px] text-xs font-medium leading-none">Not in the app yet</span>}
      </div>
    </li>
  );
}

// ---------- 2. What you say ----------

function WhatYouSay() {
  const [clean, setClean] = useState(false);
  return (
    <>
      <Title>What you say: drop the words that add nothing</Title>
      <section aria-label="Example" className="mt-6 flex min-h-[236px] flex-col rounded-2xl border border-line bg-card p-5">
        <div aria-live="polite" className="flex-1 pb-4">
          {clean ? (
            <>
              <p className="font-display text-2xl font-medium leading-normal">I think we should start on Monday.</p>
              <p className="pt-2.5 text-[15px] leading-[1.45] text-ink-2">Same point, five fewer words. You sound sure of it.</p>
            </>
          ) : (
            <p className="font-display text-2xl font-medium leading-normal">
              <Extra>Um,</Extra> <Extra>so</Extra> I think we should, <Extra>like,</Extra> <Extra>uh,</Extra> <Extra>basically</Extra> start on Monday.
            </p>
          )}
        </div>
        <button type="button" onClick={() => setClean(!clean)} className="h-11 self-start rounded-full border border-line-strong bg-card px-[18px] text-[15px] font-medium">
          {clean ? "Put them back" : "Take them out"}
        </button>
      </section>
      <ul className="mt-5">
        <Kind name="Non-words" text="Sounds you make while you think." examples={["um", "uh", "hmm"]} />
        <Kind name="Fillers" text="Real words you say out of habit." examples={["like", "basically", "you know"]} />
      </ul>
      {/* Why an "um" lowers the Pause score. */}
      <p className="border-t border-line pt-4 text-[15px] font-medium leading-[1.45]">Swap them for a short pause.</p>
    </>
  );
}

/** A word to drop, marked as fillers are in the transcript. */
function Extra({ children }: { children: ReactNode }) {
  return <span className="rounded-md bg-coral-tint box-decoration-clone px-1.5 py-px text-coral-text">{children}</span>;
}

function Kind({ name, text, examples }: { name: string; text: string; examples: string[] }) {
  return (
    <li className="border-t border-line py-4">
      <h2 className="font-display text-lg font-medium leading-[1.2]">{name}</h2>
      <p className="pt-[5px] text-[15px] leading-[1.45] text-ink-2">{text}</p>
      <p className="flex flex-wrap gap-1.5 pt-2.5 text-[15px] leading-normal">
        {examples.map((e) => (
          <Extra key={e}>{e}</Extra>
        ))}
      </p>
    </li>
  );
}

// ---------- 3. How you say it ----------

// Each picture is the thing itself, done with type.
const VOICE: { metric: Metric; text: string; picture: ReactNode }[] = [
  {
    metric: "volume",
    text: "How loud or soft you are. Go louder on the words that matter.",
    picture: (
      <span className="flex items-baseline gap-[5px]">
        <span className="text-[13px]">this</span>
        <span className="text-[30px] font-bold">big</span>
      </span>
    ),
  },
  {
    metric: "pause",
    text: "The silence between words. It lets your point sink in.",
    picture: (
      <span className="flex items-center gap-1.5 text-[17px]">
        wait
        <span className="h-[18px] w-[26px] rounded border-[1.5px] border-dashed border-ink-2" />
        for it
      </span>
    ),
  },
  {
    metric: "rate",
    text: "How fast or slow you talk. Slow down for the big moments.",
    picture: (
      <span className="flex flex-col items-center gap-2">
        <span className="text-[15px] italic tracking-[-0.07em]">quickquickquick</span>
        <span className="-mr-[0.32em] text-[17px] tracking-[0.32em]">slow</span>
      </span>
    ),
  },
  {
    metric: "melody",
    text: "How high and low your voice goes. Too flat sounds bored.",
    picture: (
      <span className="flex gap-1.5 text-[17px]">
        <span className="translate-y-2">up</span>
        <span className="-translate-y-[9px]">and</span>
        <span className="translate-y-2">down</span>
      </span>
    ),
  },
  {
    metric: "tonality",
    text: "The feeling in your voice. It should match your words.",
    picture: (
      <span className="flex gap-2 font-voice text-[21px] font-normal italic">
        <span>Sure.</span>
        <span>Sure?</span>
      </span>
    ),
  },
];

function HowYouSayIt() {
  return (
    <>
      <Title>How you say it: your five vocal foundations</Title>
      <p className="pt-3 text-[15px] leading-normal text-ink-2">You’ll work on one at a time, starting with the one that needs it most.</p>
      <ul className="mt-5 border-b border-line">
        {VOICE.map(({ metric, text, picture }) => (
          <li key={metric} className="flex items-center gap-4 border-t border-line py-[11px]">
            <div aria-hidden="true" className="flex h-[68px] w-[116px] shrink-0 items-center justify-center whitespace-nowrap rounded-[14px] border border-line bg-card font-display font-medium leading-none">
              {picture}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-[17px] font-medium leading-[1.2]">{LABEL[metric]}</h2>
              <p className="pt-1 text-sm leading-[1.4] text-ink-2">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export function FoundationsNext({ part, onNext }: { part: number; onNext: () => void }) {
  return <Button onClick={onNext}>{part < PARTS - 1 ? "Next" : "Got it"}</Button>;
}
