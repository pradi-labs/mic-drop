"use client";

import Link from "next/link";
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
  wordRows,
  WORD_MAX,
  WORDS_MAX,
  zoneGroups,
  zoneLabel,
} from "./model";
import { type PushState, turnOffHere } from "@/lib/push";
import { dataChanged } from "@/lib/tabCache";
import { type Field, Heading, INPUT, type Save, SaveNote, type Status, Switch } from "./parts";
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
      <ReminderSection
        initial={initial.reminder}
        status={status.reminder_time}
        save={save}
        preview={preview ? (previewDevice ?? "ask") : undefined}
      />
      <NameSection initial={initial.name} placeholder={email.split("@")[0]} status={status.display_name} save={save} />
      <WordsSection initial={initial.words} status={status.five_words} save={save} />
      <section className="flex flex-col border-t border-line pt-5" aria-labelledby="profile-settings">
        <Heading id="profile-settings">Settings</Heading>
        <RecordingsRow />
        <ZoneRow initial={initial.timezone} status={status.timezone} save={save} />
        <Link href={preview ? "/home-preview/how-it-works" : "/how-it-works"} className="flex min-h-14 items-center justify-between gap-4 border-t border-line py-3">
          <span className="text-[15px] font-medium leading-[1.2]">How it works</span>
          <span className="flex shrink-0 items-center gap-2 text-[13px] text-ink-2">
            What speaking well takes
            <Chevron />
          </span>
        </Link>
      </section>
      <form action="/auth/signout" method="post" onSubmit={signOut} className="flex items-center justify-between gap-4 border-t border-line pt-4">
        <span className="min-w-0 truncate text-[13px] leading-[1.35] text-ink-2">{email}</span>
        <button type="submit" className="flex h-11 shrink-0 items-center">
          {/* 34 px to look at, 44 to tap. */}
          <span className="flex h-[34px] items-center rounded-full border border-error px-4 text-[13px] font-medium leading-none text-error">Sign out</span>
        </button>
      </form>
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
    <section className="flex flex-col border-t border-line pt-5 pb-6">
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
    </section>
  );
}

function WordsSection({ initial, status, save }: { initial: string[]; status?: Status; save: Save }) {
  const [words, setWords] = useState(initial);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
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
      <div className="flex items-start justify-between gap-3">
        <Heading id="profile-words" status={status}>
          Your 5 words{editing && ` · ${words.length} of ${WORDS_MAX}`}
        </Heading>
        {/* 44 px to tap, without making the heading taller. */}
        <button
          type="button"
          aria-expanded={editing}
          aria-label={editing ? "Done with your words" : words.length ? "Edit your words" : "Add your words"}
          onClick={() => {
            if (draft) addDraft(); // the box goes away, and it may not lose focus first
            setEditing(!editing);
          }}
          className="-my-4 -mr-3 flex h-11 shrink-0 items-center px-3 text-[13px] font-medium underline underline-offset-[3px]"
        >
          {editing ? "Done" : words.length ? "Edit" : "Add"}
        </button>
      </div>
      {editing && <p className="pb-3 text-[13px] leading-[1.35] text-ink-2">How you want people to describe you.</p>}
      {words.length === 0 && !editing && <p className="text-[13px] leading-[1.35] text-ink-2">None yet.</p>}
      {words.length > 0 && (
        <div className={editing ? "pb-3" : ""}>
          <WordTiles
            words={words}
            tile={(w, size) =>
              editing ? (
                <button type="button" onClick={() => change(words.filter((x) => x !== w))} aria-label={`Remove ${w}`} className={`${TILE} ${size} gap-1.5 border-line-strong bg-card font-medium`}>
                  <span className="min-w-0 break-words hyphens-auto">{w}</span>
                  <span aria-hidden="true" className="text-ink-2">
                    ×
                  </span>
                </button>
              ) : (
                <span className={`${TILE} ${size} border-line bg-card font-medium`}>
                  <span className="min-w-0 break-words hyphens-auto">{w}</span>
                </span>
              )
            }
          />
        </div>
      )}
      {editing && !full && (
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
          <div className="pt-3">
            <WordTiles
              words={SUGGESTIONS.filter((s) => !words.includes(s))}
              tile={(s, size) => (
                <button type="button" onClick={() => change(addWord(words, s))} className={`${TILE} ${size} border-dashed border-line-strong text-ink-2`}>
                  + {s}
                </button>
              )}
            />
          </div>
        </>
      )}
      {editing && full && <p className="text-[13px] leading-[1.35] text-ink-2">That’s all five. Tap one to swap it out.</p>}
    </section>
  );
}

const TILE = "flex min-h-11 w-full items-center justify-center rounded-xl border px-2 py-2 text-center leading-[1.2]";

/** Words as tiles that fill each row (wordRows), smaller when a row has a lot to hold. */
function WordTiles({ words, tile }: { words: string[]; tile: (word: string, size: string) => ReactNode }) {
  return (
    <ul className="flex flex-col gap-2">
      {wordRows(words).map((row) => {
        const letters = row.join("").length;
        const size = letters > 26 ? "text-xs" : letters > 20 ? "text-[13px]" : "text-[15px]";
        return (
          <li key={row.join()}>
            <ul className="flex gap-2">
              {row.map((w) => (
                <li key={w} className="flex min-w-0 flex-auto">
                  {tile(w, size)}
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

/** One row: the zone on the right, and the phone's own picker opens from anywhere on it. */
function ZoneRow({ initial, status, save }: { initial: string; status?: Status; save: Save }) {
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
    if (!(await save("timezone", next))) setZone(before);
  }

  return (
    <div className="flex flex-col border-t border-line">
      <div className="relative flex min-h-14 items-center justify-between gap-4 rounded-lg py-3 has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-ink">
        <span className="flex shrink-0 items-baseline gap-2">
          <label htmlFor="profile-zone" className="text-[15px] font-medium leading-[1.2]">
            Time zone
          </label>
          <SaveNote status={status} />
        </span>
        <span className="flex min-w-0 items-center gap-2 text-[13px] text-ink-2" aria-hidden="true">
          <span className="truncate">{zoneLabel(zone)}</span>
          <Chevron />
        </span>
        {/* Invisible over the whole row. 16 px, or an iPhone zooms in. */}
        <select
          id="profile-zone"
          className="absolute inset-0 size-full cursor-pointer appearance-none text-base opacity-0"
          value={zone}
          onChange={(e) => change(e.target.value)}
        >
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
      </div>
      {device && device !== zone && (
        <button type="button" onClick={() => change(device)} className="self-start pb-4 text-left text-[13px] font-medium underline underline-offset-[3px]">
          Use this device’s zone: {zoneLabel(device)}
        </button>
      )}
    </div>
  );
}

type Confirm = { days: 30 | 90 } | { days: null } | null;

/** One row with the space used; it opens to the switch and the ways to delete. */
function RecordingsRow() {
  const [open, setOpen] = useState(false);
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
  const value =
    usage === undefined ? "" : usage === null ? "Not on this browser" : usage.count === 0 && !on ? "Off" : formatBytes(usage.bytes);
  return (
    <div className="flex flex-col border-t border-line">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left"
        >
          <span className="text-[15px] font-medium leading-[1.2]">Recordings on this device</span>
          <span className="flex shrink-0 items-center gap-2 text-[13px] text-ink-2 tabular-nums">
            {value}
            <Chevron down={open} />
          </span>
        </button>
      </h3>
      {open && (
        <div className="flex flex-col pl-4">
          <Row label="Save new recordings" hint={usage === null ? "This browser can’t save recordings." : "So you can play them back."}>
            <Switch on={on} label="Save recordings on this device" onClick={toggle} />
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

          <Row label={<span className={none ? "" : "text-error"}>Delete all recordings</span>} hint={usage ? `${usage.count} ${usage.count === 1 ? "recording" : "recordings"}` : undefined}>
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
          <p aria-live="polite" className={`text-[13px] leading-[1.35] text-ink-2 ${note ? "pb-4" : ""}`}>
            {note}
          </p>
        </div>
      )}
    </div>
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

function Chevron({ down = false }: { down?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className={`shrink-0 stroke-ink-2 ${down ? "rotate-90" : ""}`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
