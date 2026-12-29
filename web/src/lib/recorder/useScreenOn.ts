import { useEffect } from "react";

/** Keep the phone awake while recording: a few minutes is long enough for the screen to lock. */
export function useScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    navigator.wakeLock.request("screen").then(
      (l) => {
        if (over) void l.release();
        else lock = l;
      },
      () => {}, // low battery, or not allowed: the recording still works
    );
    return () => {
      over = true;
      void lock?.release();
    };
  }, [on]);
}
