"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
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

/** The talk saved in this browser: undefined on the server, null when there's none. */
export function useTalk(userId: string): { talk: Talk | null | undefined; save: (t: Talk | null) => boolean } {
  const key = prepKey(userId);
  const raw = useSyncExternalStore(subscribe, () => read(key), () => undefined);
  const talk = useMemo(() => (raw === undefined ? undefined : parseTalk(raw)), [raw]);
  const save = useCallback(
    (t: Talk | null) => {
      try {
        if (t) localStorage.setItem(key, JSON.stringify(t));
        else localStorage.removeItem(key);
      } catch {
        return false;
      }
      window.dispatchEvent(new Event(CHANGED));
      return true;
    },
    [key],
  );
  return { talk, save };
}
