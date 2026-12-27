"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

// The Performance's curtain timings (DESIGN.md, "Performance animation spec"). The one place the
// app runs custom animation; everything else uses the token transitions.
export const CLOSING_MS = 550;
export const CLOSED_HOLD_MS = 1100; // the spec allows 600 to 1100; the title card takes 350 of it to ease in
export const LEAVE_HOLD_MS = 600;
export const OPENING_MS = 800;
export const STAND_MS = 900;
export const LIVE_UI_MS = 300;
// The streak moment after today's first pass (#79): the clapperboard snaps shut (560 ms, #156) and the streak rises
// in (280 ms from 420 ms), in CSS (globals.css), then it holds and goes back to Stage. The hold
// also applies under reduced motion.
export const STREAK_HOLD_MS = 2200; // from the start until it goes back to Stage

// The applause while a Performance is scored (#95). Scoring is one request, so the checklist is
// paced: a step ticks off every SCORE_TICK_MS and the last waits for the answer. "Bravo." holds
// for BRAVO_HOLD_MS, then the Dashboard.
export const SCORE_TICK_MS = 3000;
export const BRAVO_HOLD_MS = 2400;

/** cubic-bezier(x1, y1, x2, y2) as a function of time 0..1. */
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}
export const easeInOut = bezier(0.4, 0, 0.2, 1); // closing
export const easeOut = bezier(0.2, 0.8, 0.2, 1); // opening, the stand

const query = "(prefers-reduced-motion: reduce)";
function subscribe(cb: () => void) {
  const m = window.matchMedia(query);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

/**
 * Time 0..1 through `ms` from when `key` last changed (null: hold at 0). Jumps straight to 1
 * under reduced motion. Calls `onDone` once at the end.
 */
export function useProgress(key: string | null, ms: number, onDone?: () => void): number {
  const reduced = useReducedMotion();
  // The time is kept with the run it belongs to, so a new run starts at 0 without a reset.
  const [run, setRun] = useState<{ key: string | null; t: number }>({ key: null, t: 0 });
  useEffect(() => {
    if (key === null) return;
    if (reduced || ms <= 0) {
      const id = setTimeout(() => onDone?.(), 0);
      return () => clearTimeout(id);
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      setRun({ key, t: p });
      if (p < 1) raf = requestAnimationFrame(tick);
      else onDone?.();
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      // Forget this run: the next one can have the same key (the Performance opened again), and
      // would show this one's last frame before its own first (#119).
      setRun({ key: null, t: 0 });
    };
    // onDone is read when the run ends; restarting on its identity would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms, reduced]);
  if (key === null) return 0;
  if (reduced || ms <= 0) return 1;
  return run.key === key ? run.t : 0;
}

/** After `ms` (0 under reduced motion), call `fn`. Restarts when `key` changes. */
export function useAfter(key: string | null, ms: number, fn: () => void) {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (key === null) return;
    const id = setTimeout(fn, reduced ? 0 : ms);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms, reduced]);
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
