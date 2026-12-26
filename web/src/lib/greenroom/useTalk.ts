"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { parseTalk, prepKey, type Talk } from "./prep";

const CHANGED = "micdrop-prep";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage switched off
  }
}

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const unsent = (key: string) => `${key}:unsent`; // the account doesn't have this browser's change yet

function write(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Sends this browser's talk to the account. Until it gets there, it's marked to be sent again. */
async function send(userId: string, talk: Talk) {
  const key = prepKey(userId);
  const sent = JSON.stringify(talk);
  write(unsent(key), "1");
  try {
    const { error } = await createClient()
      .from("talks")
      .upsert({ user_id: userId, title: talk.title, kind: talk.kind, starts_at: talk.when, minutes: talk.minutes });
    if (!error && read(key) === sent) write(unsent(key), null);
  } catch {
    // Offline: next time.
  }
}

/** The account's copy wins, unless this browser has a change (or a talk from before accounts kept it). */
async function sync(userId: string) {
  const key = prepKey(userId);
  const mine = parseTalk(read(key));
  if (mine && read(unsent(key))) return send(userId, mine);
  try {
    const { data, error } = await createClient().from("talks").select("title, kind, starts_at, minutes").eq("user_id", userId).maybeSingle();
    if (error || read(unsent(key))) return;
    if (!data) return mine ? void send(userId, mine) : undefined;
    const theirs = JSON.stringify({ title: data.title, kind: data.kind, when: String(data.starts_at).slice(0, 16), minutes: data.minutes });
    if (parseTalk(theirs) && theirs !== JSON.stringify(mine) && write(key, theirs)) window.dispatchEvent(new Event(CHANGED));
  } catch {
    // Offline: this browser's copy still shows.
  }
}

/** The talk, kept in this browser so it shows at once, and in the account so every device has it:
 * undefined on the server, null when there's none. */
export function useTalk(userId: string): { talk: Talk | null | undefined; save: (t: Talk) => boolean } {
  const key = prepKey(userId);
  const raw = useSyncExternalStore(subscribe, () => read(key), () => undefined);
  const talk = useMemo(() => (raw === undefined ? undefined : parseTalk(raw)), [raw]);
  useEffect(() => {
    if (UUID.test(userId)) void sync(userId); // not the preview's sample id
  }, [userId]);
  const save = useCallback(
    (t: Talk) => {
      if (!write(key, JSON.stringify(t))) return false;
      window.dispatchEvent(new Event(CHANGED));
      if (UUID.test(userId)) void send(userId, t);
      return true;
    },
    [key, userId],
  );
  return { talk, save };
}
