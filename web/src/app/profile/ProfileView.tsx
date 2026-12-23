"use client";

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { deleteRecordings, type DeviceUsage, deviceUsage, saveOnDevice, setSaveOnDevice } from "@/lib/device/store";
import { createClient } from "@/lib/supabase/client";
import {
  addWord,
  addWords,
  cleanName,
  deviceZone,
  formatBytes,
  NAME_MAX,
  SUGGESTIONS,
  timeZones,
  WORD_MAX,
  WORDS_MAX,
  zoneGroups,
  zoneLabel,
} from "./model";
import { type PushState, turnOffHere } from "@/lib/push";
import { dataChanged } from "@/lib/tabCache";
import { type Field, Heading, INPUT, type Save, type Status, Switch } from "./parts";
import { ReminderSection } from "./ReminderSection";

type Initial = { name: string; words: string[]; timezone: string; reminder: string | null };

/**
 * Each change saves on its own (no Save button), and says so next to the field. `preview` (the
 * dev preview) pretends instead of writing.
 */
function useSave(userId: string, preview?: boolean) {
  const [status, setStatus] = useState<Partial<Record<Field, Status>>>({});
  const timers = useRef<Partial<Record<Field, ReturnType<typeof setTimeout>>>>({});
  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach((id) => clearTimeout(id));
  }, []);

  async function save(field: Field, value: string | string[] | null): Promise<boolean> {
    clearTimeout(timers.current[field]);
    setStatus((s) => ({ ...s, [field]: "saving" }));
    const ok = preview ? await new Promise<boolean>((r) => setTimeout(() => r(true), 300)) : await write(field, value);
    setStatus((s) => ({ ...s, [field]: ok ? "saved" : "failed" }));
    if (ok) timers.current[field] = setTimeout(() => setStatus((s) => ({ ...s, [field]: "idle" })), 2000);
    return ok;
  }

  async function write(field: Field, value: string | string[] | null): Promise<boolean> {
    // `.select()` so a write that matched no row (signed out in another tab) isn't a "Saved".
    const { data, error } = await createClient()
      .from("profiles")
      .update({ [field]: value })
      .eq("id", userId)
      .select("id");
    const ok = !error && (data?.length ?? 0) > 0;
    if (ok) dataChanged();
    return ok;
  }
  return { status, save };
}

export function ProfileView({
  userId,
  email,
  initial,
  preview,
  previewDevice,
}: {
  userId: string;
  email: string;
  initial: Initial;
  preview?: boolean;
  previewDevice?: PushState; // with preview: what this device allows
}) {
  const { status, save } = useSave(userId, preview);
  const [zone, setZone] = useState(initial.timezone); // the reminder names the zone it uses

  /** Take this device off the reminders first, but never hold up signing out for it. */
  async function signOut(e: FormEvent<HTMLFormElement>) {
    if (preview) return;
    e.preventDefault();
    const form = e.currentTarget;
    await Promise.race([turnOffHere(), new Promise((r) => setTimeout(r, 2000))]);
    form.submit();
  }
  return (
    <div className="flex flex-col">
      <NameSection initial={initial.name} placeholder={email.split("@")[0]} status={status.display_name} save={save} />
      <WordsSection initial={initial.words} status={status.five_words} save={save} />
      <ReminderSection
        initial={initial.reminder}
        zone={zone}
        status={status.reminder_time}
        save={save}
        preview={preview ? (previewDevice ?? "ask") : undefined}
      />
      <RecordingsSection />
      <ZoneSection initial={initial.timezone} status={status.timezone} save={save} onChange={setZone} />
      <section className="mt-8 border-t border-line">
        <form action="/auth/signout" method="post" onSubmit={signOut}>
          <button type="submit" className="flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left">
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-[15px] font-medium leading-[1.2]">Sign out</span>
              {email && <span className="truncate text-[13px] leading-[1.35] text-ink-2">{email}</span>}
            </span>
            <Chevron />
          </button>
        </form>
      </section>
      <p className="border-t border-line pt-4 text-xs leading-[1.4] text-ink-2">
        Mic Drop 1.0 · Method from Vinh Giang’s Record &amp; Review workbook.
      </p>
    </div>
  );
}

function NameSection({ initial, placeholder, status, save }: { initial: string; placeholder: string; status?: Status; save: Save }) {
  const [value, setValue] = useState(initial);
  const saved = useRef(cleanName(initial));
  async function commit() {
    const name = cleanName(value);
    setValue(name ?? "");
    if (name === saved.current) return;
    if (await save("display_name", name)) saved.current = name;
  }
  return (
    <section className="flex flex-col pb-6">
      <Heading status={status}>
        <label htmlFor="profile-name">Your name</label>
      </Heading>
      <input
        id="profile-name"
        className={INPUT}
        value={value}
        maxLength={NAME_MAX}
        autoComplete="given-name"
        enterKeyHint="done"
        placeholder={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <p className="pt-2 text-[13px] leading-[1.35] text-ink-2">
        Stage greets you with it: “Hey {cleanName(value) ?? placeholder}.”
      </p>
    </section>
  );
}

function WordsSection({ initial, status, save }: { initial: string[]; status?: Status; save: Save }) {
  const [words, setWords] = useState(initial);
  const [draft, setDraft] = useState("");
  const full = words.length >= WORDS_MAX;

  // Only the latest change may roll the screen back: an older failed save must not undo a later
  // one that worked.
  const latest = useRef(0);
  async function change(next: string[]) {
    if (next === words) return;
    const before = words;
    const mine = ++latest.current;
    setWords(next);
    if (!(await save("five_words", next)) && mine === latest.current) setWords(before);
  }
  function addDraft() {
    const next = addWords(words, draft);
    setDraft("");
    void change(next);
  }

  return (
    <section className="flex flex-col border-t border-line pt-5 pb-6" aria-labelledby="profile-words">
      <Heading id="profile-words" status={status}>
        Your 5 words · {words.length} of {WORDS_MAX}
      </Heading>
      <p className="pb-3 text-[13px] leading-[1.35] text-ink-2">
        How you want people to describe you after you speak. The tonality judge listens for these.
      </p>
      {words.length > 0 && (
        <ul className="flex flex-wrap gap-2 pb-3">
          {words.map((w) => (
            <li key={w}>
              <button
                type="button"
                onClick={() => change(words.filter((x) => x !== w))}
                aria-label={`Remove ${w}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-card pr-2.5 pl-3.5 text-sm font-medium"
              >
                {w}
                <span aria-hidden="true" className="text-ink-2">
                  ×
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <>
          <input
            aria-label="Add a word"
            className={INPUT}
            value={draft}
            maxLength={WORD_MAX + 5}
            enterKeyHint="enter"
            autoCapitalize="none"
            placeholder="Type a word, then Enter"
            onChange={(e) => {
              const v = e.target.value;
              // A comma or space ends a word, as on a phone keyboard there's often no Enter. A paste
              // can hold several: add every finished one and keep the last part as the draft.
              const parts = v.split(/[,\s]+/);
              if (parts.length > 1) {
                const next = addWords(words, parts.slice(0, -1).join(" "));
                setDraft(parts.at(-1) ?? "");
                void change(next);
              } else setDraft(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addDraft();
              }
            }}
            onBlur={() => draft && addDraft()}
          />
          <div className="flex flex-wrap gap-2 pt-3">
            {SUGGESTIONS.filter((s) => !words.includes(s)).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => change(addWord(words, s))}
                className="inline-flex h-9 items-center rounded-full border border-dashed border-line-strong px-3.5 text-sm text-ink-2"
              >
                + {s}
              </button>
            ))}
          </div>
        </>
      )}
      {full && <p className="text-[13px] leading-[1.35] text-ink-2">That’s all five. Tap one to swap it out.</p>}
    </section>
  );
}

function ZoneSection({ initial, status, save, onChange }: { initial: string; status?: Status; save: Save; onChange: (zone: string) => void }) {
  const [zone, setZone] = useState(initial);
  // The device's zone and the list are browser-only, so they arrive after the first render.
  const [device, setDevice] = useState<string | null>(null);
  const [zones, setZones] = useState<string[]>([initial]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only values, read once
    setDevice(deviceZone());
    setZones(timeZones(initial));
  }, [initial]);

  async function change(next: string) {
    if (next === zone) return;
    const before = zone;
    setZone(next);
    if (await save("timezone", next)) onChange(next);
    else setZone(before);
  }

  return (
    <section className="flex flex-col border-t border-line mt-6 pt-5">
      <Heading status={status}>
        <label htmlFor="profile-zone">Time zone</label>
      </Heading>
      <select id="profile-zone" className={`${INPUT} appearance-none`} value={zone} onChange={(e) => change(e.target.value)}>
        {zoneGroups(zones).map(([region, list]) => (
          <optgroup key={region} label={region}>
            {list.map((z) => (
              <option key={z} value={z}>
                {zoneLabel(z)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <p className="pt-2 text-[13px] leading-[1.35] text-ink-2">When your day starts, for your streak, focus weeks and reminder.</p>
      {device && device !== zone && (
        <button type="button" onClick={() => change(device)} className="self-start pt-2 text-[13px] font-medium underline underline-offset-[3px]">
          Use this device’s zone: {zoneLabel(device)}
        </button>
      )}
    </section>
  );
}

type Confirm = { days: 30 | 90 } | { days: null } | null;

function RecordingsSection() {
  const [on, setOn] = useState(true);
  const [usage, setUsage] = useState<DeviceUsage | undefined>(undefined); // undefined: still reading
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [note, setNote] = useState<string | null>(null);

  async function refresh() {
    setUsage(await deviceUsage());
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is browser-only
    setOn(saveOnDevice());
    void deviceUsage().then(setUsage);
  }, []);

  function toggle() {
    setSaveOnDevice(!on);
    setOn(!on);
  }
  async function remove(days: number | null) {
    setConfirm(null);
    try {
      const n = await deleteRecordings(days ?? undefined);
      setNote(n === 0 ? "Nothing to delete." : `Deleted ${n} ${n === 1 ? "recording" : "recordings"} from this device.`);
    } catch {
      setNote("Couldn’t delete them. Try again.");
    }
    await refresh();
  }

  const none = usage === null || usage?.count === 0;
  return (
    <section className="flex flex-col border-t border-line pt-5" aria-labelledby="profile-recordings">
      <Heading id="profile-recordings">Recordings on this device</Heading>
      <div className="flex items-center justify-between gap-4 pb-3.5">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[15px] font-medium leading-[1.2]">Save recordings on this device</span>
          <span className="text-[13px] leading-[1.35] text-ink-2">
            So you can play them back. The audio stays here; only scores and transcripts go to the server.
          </span>
        </div>
        <Switch on={on} label="Save recordings on this device" onClick={toggle} />
      </div>

      <Row label="Space used" hint={usage === undefined ? " " : usage === null ? "This browser can’t save recordings." : `${usage.count} ${usage.count === 1 ? "recording" : "recordings"}`}>
        <span className="text-sm font-medium tabular-nums">{usage ? formatBytes(usage.bytes) : ""}</span>
      </Row>

      <Row label="Delete recordings older than">
        <div className="grid w-[130px] grid-cols-2 rounded-full bg-off/60 p-[3px]">
          {([30, 90] as const).map((d) => (
            <button
              key={d}
              type="button"
              disabled={none}
              onClick={() => setConfirm({ days: d })}
              className="h-9 rounded-full text-[13px] text-ink-2 disabled:opacity-40"
            >
              {d} d
            </button>
          ))}
        </div>
      </Row>

      <Row label={<span className={none ? "" : "text-error"}>Delete all recordings</span>} hint="Asks you to confirm first">
        <button
          type="button"
          disabled={none}
          onClick={() => setConfirm({ days: null })}
          className="h-9 rounded-full border border-line-strong px-3.5 text-[13px] font-medium disabled:opacity-40"
        >
          Delete
        </button>
      </Row>

      {confirm && (
        <div role="alertdialog" aria-labelledby="profile-confirm" className="mt-1 mb-2 flex flex-col gap-3 rounded-2xl border border-line-strong bg-card p-4">
          <p id="profile-confirm" className="text-[15px] leading-[1.35]">
            {confirm.days == null
              ? "Delete every recording on this device?"
              : `Delete recordings older than ${confirm.days} days from this device?`}{" "}
            <span className="text-ink-2">Your scores and transcripts stay. Audio can’t be brought back.</span>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => remove(confirm.days)}
              className="h-11 flex-1 rounded-full bg-error text-[15px] font-medium text-on-ink"
            >
              Delete
            </button>
            <button type="button" onClick={() => setConfirm(null)} className="h-11 flex-1 rounded-full border border-line-strong text-[15px]">
              Cancel
            </button>
          </div>
        </div>
      )}
      <p aria-live="polite" className="text-[13px] leading-[1.35] text-ink-2">
        {note}
      </p>
    </section>
  );
}

function Row({ label, hint, children }: { label: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 border-t border-line py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[15px] font-medium leading-[1.2]">{label}</span>
        {hint && <span className="text-[13px] leading-[1.35] text-ink-2">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="shrink-0 stroke-ink-2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
