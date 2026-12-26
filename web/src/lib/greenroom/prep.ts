// Rehearsal prep (#136): a talk that's coming up, and what to practise on the days before it.
// Kept in this browser under the person's id, and in the account (useTalk.ts).

import { addDays } from "@/lib/home/model";
import { HARD_STOP_SECONDS } from "@/lib/recorder/take";

export const KINDS = ["Interview", "Presentation", "Toast", "Pitch"] as const;
export type Kind = (typeof KINDS)[number];
export const LENGTHS = [5, 10, 15, 20, 30, 45, 60] as const;

/** `when`: local time, as a datetime-local input gives it: "2026-12-31T11:00". */
export type Talk = { title: string; kind: Kind; when: string; minutes: number };

export type PlanStep = { day: string; title: string; note: string; action: { label: string; href: string } };

const OUT_LOUD: Record<Kind, string> = {
  Interview: "Answer “Tell me about yourself” in 2 minutes",
  Presentation: "Your opening 2 minutes, out loud",
  Toast: "Your toast out loud, standing up",
  Pitch: "Your 2-minute version, no slides",
};

const warmUp = { label: "Start today’s warm-up", href: "/exercise/A1-tongue-twister?from=green-room" };

export const TAKE_MINUTES = HARD_STOP_SECONDS / 60;

/**
 * What /record shows instead of a prompt when it's opened from the plan (`/record?talk=toast`, or
 * `?talk=dress` for the dress rehearsal). null for anything else: a normal take with a prompt.
 */
export function talkTake(talk: string | string[] | undefined): { label: string; text: string } | null {
  if (talk === "dress") return { label: "Dress rehearsal", text: `Your talk, from the very start. Recording stops at ${TAKE_MINUTES} minutes.` };
  const kind = KINDS.find((k) => k.toLowerCase() === talk);
  return kind ? { label: "Run-through", text: `${OUT_LOUD[kind]}.` } : null;
}

/** Days from `today` to the talk. Negative once it's over. */
export function daysTo(talk: Talk, today: string): number {
  return Math.round((Date.parse(`${talk.when.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** Today's warm-up, then the last three days and the day itself. A talk sooner than that keeps the end of the plan. */
export function planFor(talk: Talk, today: string): PlanStep[] {
  const left = daysTo(talk, today);
  if (left < 0) return [];
  const day = talk.when.slice(0, 10);
  const steps: PlanStep[] = [
    { day: addDays(day, -3), title: "Run-through", note: OUT_LOUD[talk.kind], action: { label: "Start today’s run-through", href: `/record?talk=${talk.kind.toLowerCase()}` } },
    { day: addDays(day, -2), title: "Warm-up + Spotlight Flight", note: "Fill a big room without shouting", action: { label: "Start Spotlight Flight", href: "/exercise/V5-spotlight-flight?from=green-room" } },
    { day: addDays(day, -1), title: "Dress rehearsal", note: talk.minutes > TAKE_MINUTES ? `Your first ${TAKE_MINUTES} minutes, as one scored take` : "One scored take, start to finish", action: { label: "Start the dress rehearsal", href: "/record?talk=dress" } },
    { day, title: "The day", note: "5-minute warm-up, then go", action: warmUp },
  ].filter((s) => s.day >= today);
  return left > 3 ? [{ day: today, title: "Warm-up · 5 min", note: "Tongue twister + Siren", action: warmUp }, ...steps] : steps;
}

export const prepKey = (userId: string) => `micdrop-prep:${userId}`;

/** What's saved, or null when there's nothing or it isn't a talk. */
export function parseTalk(raw: string | null): Talk | null {
  try {
    const t = JSON.parse(raw ?? "null") as Partial<Talk> | null;
    if (!t || typeof t.title !== "string" || !KINDS.includes(t.kind as Kind)) return null;
    if (typeof t.when !== "string" || Number.isNaN(Date.parse(t.when)) || !(Number(t.minutes) > 0)) return null;
    return { title: t.title, kind: t.kind as Kind, when: t.when, minutes: Number(t.minutes) };
  } catch {
    return null;
  }
}

/** Today on this phone, "2026-12-24": the talk's time is the phone's too. */
export function phoneToday(now = new Date()): string {
  return now.toLocaleDateString("en-CA");
}

export function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" });
}

/** "Thu 31 Dec, 11:00". */
export function whenText(when: string): string {
  const date = new Date(`${when.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return `${date.replace(",", "")}, ${when.slice(11, 16)}`;
}

export function countdown(left: number): string {
  return left === 0 ? "Today" : left === 1 ? "Tomorrow" : `${left} days to go`;
}
