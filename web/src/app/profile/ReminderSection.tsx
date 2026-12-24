"use client";

import { useEffect, useRef, useState } from "react";
import { type PushState, pushState, refreshHere, turnOnHere } from "@/lib/push";
import { DEFAULT_REMINDER, zoneLabel } from "./model";
import { Heading, INPUT, type Save, type Status, Switch } from "./parts";

/**
 * The practice reminder: one time, every day, as a notification. `preview` (the dev preview)
 * pretends this device is in that state and asks the browser nothing.
 */
export function ReminderSection({
  initial,
  zone,
  status,
  save,
  preview,
}: {
  initial: string | null;
  zone: string;
  status?: Status;
  save: Save;
  preview?: PushState;
}) {
  const [time, setTime] = useState(initial); // "20:00", or null when off
  const [device, setDevice] = useState<PushState | null>(preview ?? null); // null: still reading
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const saved = useRef(initial);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (preview) return;
    let live = true;
    pushState()
      .catch(() => "unsupported" as const)
      .then((s) => {
        if (live) setDevice(s);
        if (s === "ready" && saved.current) refreshHere().catch(() => {});
      });
    return () => {
      live = false;
    };
  }, [preview]);

  if (device === "off") return null;

  /** Typing or spinning the wheel passes through other times, so it saves once you stop. */
  function pick(next: string) {
    setTime(next);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => void commit(next), 800);
  }

  async function commit(next: string | null) {
    clearTimeout(settle.current);
    if (next === saved.current) return;
    const before = saved.current;
    saved.current = next;
    setTime(next);
    if (!(await save("reminder_time", next))) {
      saved.current = before;
      setTime(before);
    }
  }

  /** True once this device can get reminders. */
  async function allowHere(): Promise<boolean> {
    setBusy(true);
    setProblem(false);
    try {
      const next = preview ? (device === "ask" ? "ready" : device) : await turnOnHere();
      setDevice(next);
      return next === "ready";
    } catch {
      setProblem(true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    if (time) return commit(null);
    if (await allowHere()) await commit(DEFAULT_REMINDER);
  }

  const on = time !== null;
  const canAsk = device === "ready" || device === "ask";
  return (
    <section className="flex flex-col border-t border-line pt-5 pb-6" aria-labelledby="profile-reminder">
      <Heading id="profile-reminder" status={status}>
        Practice reminder
      </Heading>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[15px] font-medium leading-[1.2]">Remind me to practise</span>
          <span className="text-[13px] leading-[1.35] text-ink-2">One notification a day. None if you’ve already passed an exercise.</span>
        </div>
        {/* It can always be turned off, whatever this device allows. */}
        <Switch on={on} label="Remind me to practise" onClick={toggle} disabled={busy || device === null || (!on && !canAsk)} />
      </div>

      {on && (
        <>
          <label htmlFor="profile-reminder-time" className="pt-4 pb-2 text-[13px] leading-[1.35] text-ink-2">
            Every day at
          </label>
          <input
            id="profile-reminder-time"
            type="time"
            required
            className={INPUT}
            value={time}
            onChange={(e) => e.target.value && pick(e.target.value)}
            onBlur={() => void commit(time)}
          />
          <p className="pt-2 text-[13px] leading-[1.35] text-ink-2">In your time zone, {zoneLabel(zone)}. It can come a few minutes late.</p>
        </>
      )}

      {on && device === "ask" && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line-strong bg-card p-4">
          <p className="text-[13px] leading-[1.35]">This device won’t get it yet.</p>
          <button type="button" disabled={busy} onClick={() => void allowHere()} className="h-9 shrink-0 rounded-full bg-ink px-3.5 text-[13px] font-medium text-on-ink disabled:opacity-40">
            Turn on here
          </button>
        </div>
      )}
      <p aria-live="polite" className={`text-[13px] leading-[1.35] ${problem ? "text-error" : "text-ink-2"} ${problem || (device && NOTE[device]) ? "pt-3" : ""}`}>
        {problem ? "Couldn’t set up notifications. Check your connection and try again." : device && NOTE[device]}
      </p>
    </section>
  );
}

const NOTE: Partial<Record<PushState, string>> = {
  install: "On iPhone and iPad, add Mic Drop to your Home Screen first: tap Share, then Add to Home Screen, and open it from there.",
  blocked: "Notifications are blocked for Mic Drop on this device. Allow them in your browser or phone settings, then come back.",
  unsupported: "This browser can’t show notifications. Try Chrome, or Safari with Mic Drop on your Home Screen.",
};
