"use client";

import Link from "next/link";
import { useState } from "react";
import { RoomCurtain } from "@/components/RoomCurtain";
import { Button, ButtonLink } from "@/components/ui/Button";
import { countdown, daysTo, type Kind, KINDS, LENGTHS, phoneToday, planFor, shortDay, type Talk, whenText } from "@/lib/greenroom/prep";
import { useTalk } from "@/lib/greenroom/useTalk";
import { type ScriptRow } from "@/lib/greenroom/scriptStore";
import { ScriptList } from "./ScriptList";

const FIELD = "h-[46px] w-full min-w-0 rounded-[12px] border border-line-strong bg-card px-3 text-base text-ink"; // 16 px, or iPhone zooms in

/** Rehearsal prep (#136): what the talk is and when, then a plan that counts down to it. */
export function PrepScreen({ userId, home = "/green-room", scripts }: { userId: string; home?: string; scripts?: ScriptRow[] }) {
  const { talk, save } = useTalk(userId);
  const [editing, setEditing] = useState(false);
  if (talk === undefined) return <main className="min-h-dvh" />;
  const today = phoneToday();
  if (!talk || editing || daysTo(talk, today) < 0)
    return <Form talk={talk && editing ? talk : null} past={talk && !editing ? talk : null} today={today} home={home} onSave={(t) => save(t) && (setEditing(false), true)} onCancel={editing ? () => setEditing(false) : undefined} below={!editing && <ScriptList home={home} sample={scripts} />} />;

  const steps = planFor(talk, today);
  const now = steps.find((s) => s.day === today);
  const left = daysTo(talk, today);
  return (
    <main className="flex min-h-dvh flex-col pb-7">
      <Top home={home}>
        <h1 className="font-display text-[26px] font-medium leading-[1.15] break-words text-cream">{talk.title}</h1>
        <p className="flex items-baseline gap-2 text-cream/85">
          {left > 1 && <span className="tabular font-display text-[44px] font-medium leading-none text-cream">{left}</span>}
          <span className="text-sm leading-[1.3]">
            {left > 1 ? "days to go" : countdown(left)} · {whenText(talk.when)}
          </span>
        </p>
      </Top>
      <div className="flex flex-1 flex-col px-5">
        <div className="flex items-center justify-between gap-3 pt-4">
          <p className="text-[13px] text-ink-2">
            {talk.kind} · {talk.minutes} min
          </p>
          <button type="button" onClick={() => setEditing(true)} className="min-h-11 text-[13px] font-medium underline underline-offset-[3px]">
            Change
          </button>
        </div>
        <div className="flex items-baseline justify-between gap-3 pt-2 pb-3">
          <h2 className="font-display text-lg font-medium leading-[1.1]">Your countdown plan</h2>
          <span className="text-xs leading-none text-ink-2">
            {steps.length} {steps.length === 1 ? "session" : "sessions"}
          </span>
        </div>
        <ol className="border-b border-line">
          {steps.map((s) => (
            <li key={s.day} className="grid grid-cols-[54px_1fr_auto] items-center gap-3 border-t border-line py-3">
              <span className="text-xs font-medium leading-[1.2] text-ink-2">{shortDay(s.day)}</span>
              <span className="flex flex-col gap-[3px]">
                <span className="font-display text-[15px] font-medium leading-[1.2]">{s.title}</span>
                <span className="text-[12.5px] leading-[1.3] text-ink-2">{s.note}</span>
              </span>
              {s.day === today && <span className="rounded-full bg-room-tint px-2 py-[5px] text-[11px] font-medium leading-none text-room">Today</span>}
            </li>
          ))}
        </ol>
        <ScriptList home={home} sample={scripts} />
        <div className="flex-1" />
        <div className="flex flex-col gap-3 pt-[18px]">
          <ButtonLink href={(now ?? steps[0]).action.href}>{now?.action.label ?? "Warm up anyway"}</ButtonLink>
        </div>
      </div>
    </main>
  );
}

function Top({ home, children }: { home: string; children: React.ReactNode }) {
  return (
    <header className="relative px-5 pt-[46px] pb-[22px]">
      <RoomCurtain />
      <div className="relative flex flex-col gap-2">
        <Link href={home} aria-label="Back to the Green Room" className="-ml-2.5 flex size-11 items-center justify-center rounded-full text-cream">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <p className="text-[10.5px] font-medium uppercase leading-none tracking-[0.12em] text-footlight">Rehearsal prep</p>
        {children}
      </div>
    </header>
  );
}

function Form({ talk, past, today, home, onSave, onCancel, below }: { talk: Talk | null; past: Talk | null; today: string; home: string; onSave: (t: Talk) => boolean; onCancel?: () => void; below?: React.ReactNode }) {
  const [kind, setKind] = useState<Kind>(talk?.kind ?? "Interview");
  const [title, setTitle] = useState(talk?.title ?? "");
  const [when, setWhen] = useState(talk?.when ?? "");
  const [minutes, setMinutes] = useState(talk?.minutes ?? 30);
  const [error, setError] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!when) return setError("Pick the day and time.");
    if (when.slice(0, 10) < today) return setError("That day has passed. Pick one that’s coming up.");
    if (!onSave({ title: title.trim() || kind, kind, when, minutes })) setError("Couldn’t save it: this browser’s storage is off or full.");
  }

  return (
    <main className="flex min-h-dvh flex-col pb-7">
      <Top home={home}>
        <h1 className="font-display text-[26px] font-medium leading-[1.15] text-cream">{talk ? "Change your talk" : "Big talk coming up?"}</h1>
        <p className="text-sm leading-[1.4] text-cream/85">
          {past ? `“${past.title}” is done. Plan the next one.` : "Tell us what and when. The plan counts down to the day."}
        </p>
      </Top>
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col gap-5 px-5 pt-5">
        <fieldset>
          <legend className="pb-3 text-[13px] font-medium leading-none">What&rsquo;s the talk?</legend>
          <div className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <label key={k} className="flex min-h-11 cursor-pointer items-center">
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="peer sr-only" />
                <span className="inline-flex h-9 items-center rounded-full border border-line-strong bg-card px-3.5 text-sm font-medium leading-none peer-checked:border-ink peer-checked:bg-ink peer-checked:text-on-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
                  {k}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          Its name
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Product manager interview" className={`${FIELD} font-normal`} />
        </label>
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
          <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium">
            When
            <input type="datetime-local" value={when} min={`${today}T00:00`} onChange={(e) => (setWhen(e.target.value), setError(""))} aria-invalid={!!error || undefined} className={`${FIELD} appearance-none font-normal`} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium">
            How long
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={`${FIELD} font-normal`}>
              {LENGTHS.map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
        </div>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <div className="flex-1" />
        <div className="flex flex-col gap-2.5">
          <Button type="submit">{talk ? "Save" : "Build my plan"}</Button>
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
      {below && <div className="px-5 pt-4">{below}</div>}
    </main>
  );
}
