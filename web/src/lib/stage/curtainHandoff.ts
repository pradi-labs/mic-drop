// Leaving the Performance, the curtains are closed when Stage appears; Stage then opens them.
// A session flag carries that across the navigation (no URL change, nothing stored for long).
export const CURTAIN_KEY = "md:curtains-closed";

// The same on the way in: Stage's rope was just pulled, and the Performance may still be loading
// when the curtains meet. In memory, as it's one move inside the app, and it runs out by itself in
// case the Performance never opens (a redirect, no network).
const PULL_LASTS_MS = 15_000;
let pulledAt = -Infinity;
export function ropePulled() {
  pulledAt = Date.now();
}
export function ropeReset() {
  pulledAt = -Infinity;
}

/** Between Stage and the Performance, either way: whatever is loading shows closed curtains. */
export function curtainsClosed(): boolean {
  if (Date.now() - pulledAt < PULL_LASTS_MS) return true;
  try {
    return !!sessionStorage.getItem(CURTAIN_KEY);
  } catch {
    return false;
  }
}
