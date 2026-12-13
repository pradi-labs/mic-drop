"use client";

import { useEffect, useState } from "react";
import { AudioPlayer } from "@/app/record/AudioPlayer";
import { getLatestRecording, type SavedRecording } from "@/lib/device/store";

// The newest recording saved on this device, playable after closing and reopening the app (#4).
// Stands in until the Scorecard and Progress screens list recordings properly.
export function LastTake() {
  const [rec, setRec] = useState<SavedRecording | null>(null);

  useEffect(() => {
    let cancelled = false;
    getLatestRecording().then((r) => !cancelled && setRec(r));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!rec) return null;
  const when = new Date(rec.recordedAt).toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <section className="mt-4 flex flex-col gap-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-2">
        Last take · {when}
      </p>
      <AudioPlayer take={rec} />
    </section>
  );
}
