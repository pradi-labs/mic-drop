"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/app/record/AudioPlayer";
import { SubmitMessage, useSubmit } from "@/app/record/submit";
import { getLatestRecording, type SavedRecording } from "@/lib/device/store";
import { MIN_SECONDS } from "@/lib/recorder/take";
import { createClient } from "@/lib/supabase/client";

type RowStatus = "none" | "uploaded" | "processing" | "done" | "failed" | "unknown";

// The newest recording saved on this device, playable after closing and reopening the app (#4),
// with Analyse if it hasn't been scored yet (#5) and a link to its scorecard once it has (#27).
// Stands in until the Progress screen lists recordings properly.
export function LastTake() {
  const [rec, setRec] = useState<SavedRecording | null>(null);
  const [rowStatus, setRowStatus] = useState<RowStatus>("unknown");

  useEffect(() => {
    let cancelled = false;
    getLatestRecording().then(async (r) => {
      if (cancelled || !r) return;
      setRec(r);
      const { data, error } = await createClient()
        .from("recordings")
        .select("status")
        .eq("id", r.id)
        .maybeSingle();
      if (!cancelled) setRowStatus(error ? "unknown" : ((data?.status as RowStatus) ?? "none"));
    });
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
      <AnalyseLastTake key={rec.id} rec={rec} rowStatus={rowStatus} />
    </section>
  );
}

function AnalyseLastTake({ rec, rowStatus }: { rec: SavedRecording; rowStatus: RowStatus }) {
  const submit = useSubmit(rec, true);
  const busy = submit.phase === "uploading" || submit.phase === "analysing";

  if (rowStatus === "done" && submit.phase === "idle")
    return (
      <Link
        href={`/scorecard/${rec.id}`}
        className="flex h-[52px] w-full items-center justify-center rounded-full border border-ink bg-ink text-[15px] font-medium text-on-ink"
      >
        See your scorecard
      </Link>
    );
  if (rec.durationS < MIN_SECONDS)
    return <p className="text-[13px] text-ink-2">Too short to score (under {MIN_SECONDS} s).</p>;
  if (rowStatus === "unknown" && submit.phase === "idle") return null; // still checking, or offline

  return (
    <div className="flex flex-col">
      <SubmitMessage submit={submit} />
      {submit.phase !== "done" && submit.phase !== "off" && (
        <button
          type="button"
          onClick={submit.run}
          disabled={busy}
          aria-busy={busy}
          className="flex h-[52px] w-full items-center justify-center rounded-full border border-ink bg-ink text-[15px] font-medium text-white disabled:opacity-60"
        >
          {submit.phase === "uploading"
            ? "Sending your take..."
            : submit.phase === "analysing"
              ? "Listening back..."
              : submit.phase === "failed" || submit.phase === "cancelled" || rowStatus === "failed"
                ? "Retry"
                : "Analyse"}
        </button>
      )}
    </div>
  );
}
