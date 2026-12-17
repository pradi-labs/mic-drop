"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AudioPlayer } from "@/app/record/AudioPlayer";
import { SubmitError, requestEmotionScore } from "@/lib/analysis/submit";
import { getRecording, type Lookup } from "@/lib/device/store";

function useTake(recordingId: string | undefined) {
  const [found, setFound] = useState<Lookup | null>(null);
  useEffect(() => {
    if (!recordingId) return;
    let live = true;
    void getRecording(recordingId).then((r) => live && setFound(r));
    return () => {
      live = false;
    };
  }, [recordingId]);
  return found;
}

/** A take played from this phone. Audio never stays on the server, so on another device it's hidden. */
export function TakePlayer({ recordingId }: { recordingId: string }) {
  const found = useTake(recordingId);
  return found?.status === "here" ? <AudioPlayer take={found.recording} /> : null;
}

/** The neutral take, or one line saying the takes play only where they were recorded. */
export function NeutralTake({ recordingId }: { recordingId: string | undefined }) {
  const found = useTake(recordingId);
  if (!found && recordingId) return null;
  if (found?.status === "here")
    return (
      <div className="flex flex-col gap-2 rounded-[14px] border border-line bg-card px-4 py-3.5">
        <p className="text-[15px] font-medium">Your neutral take</p>
        <AudioPlayer take={found.recording} />
      </div>
    );
  return <p className="px-1 text-[13px] leading-[1.35] text-ink-2">Your takes play only on the phone you recorded them on.</p>;
}

/** Score it again (after the judge was out of quota, or a run that failed). */
export function RetryScore({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function retry() {
    setBusy(true);
    setError(null);
    try {
      await requestEmotionScore(sessionId);
    } catch (e) {
      setError(e instanceof SubmitError ? e.message : "Something went wrong. Try again.");
    }
    setBusy(false);
    router.refresh();
  }
  return (
    <>
      {error && (
        <p role="alert" className="text-center text-[13px] text-error">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void retry()}
        disabled={busy}
        className="flex h-[52px] items-center justify-center gap-2 rounded-full border border-ink bg-ink text-[15px] font-medium text-on-ink disabled:opacity-60"
      >
        {busy ? "Scoring…" : "Retry"}
      </button>
    </>
  );
}

const EVERY_MS = 3000;
const GIVE_UP_MS = 2 * 60 * 1000;

/** Still scoring: re-read every few seconds. Past 2 minutes the run died; Retry takes it over. */
export function ScoringRefresh({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      if (Date.now() - started >= GIVE_UP_MS) setStuck(true);
      else router.refresh();
    }, EVERY_MS);
    return () => clearInterval(id);
  }, [router]);
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10" aria-busy={!stuck}>
      <div className="flex-1" />
      <div className="flex flex-col gap-3" aria-live="polite">
        {!stuck && <span className="size-8 animate-spin rounded-full border-[3px] border-off border-t-ink" aria-hidden="true" />}
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">
          {stuck ? "This one got stuck." : "Scoring your range…"}
        </h1>
        <p className="text-[15px] leading-normal text-ink-2">
          {stuck ? "Your takes are measured and saved. Tap Retry to score them." : "Comparing each emotion with your neutral take."}
        </p>
      </div>
      <div className="flex-1" />
      {stuck && <RetryScore sessionId={sessionId} />}
    </main>
  );
}

