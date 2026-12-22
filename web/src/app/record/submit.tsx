"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getDevice } from "@/lib/device/store";
import { fromSubmit, type Failure } from "@/lib/analysis/failure";
import { type AnalyzeResult, type Kind, SubmitError, requestAnalysis, uploadTake } from "@/lib/analysis/submit";
import type { Take } from "@/lib/recorder/take";

// Analyse, shared by the Record screen and the Performance.

export type SubmitPhase = "idle" | "uploading" | "analysing" | "done" | "off" | "failed" | "cancelled";
export type Submit = {
  phase: SubmitPhase;
  message: string;
  failure: Failure | null;
  run: () => void;
  cancel: () => void;
};

/**
 * Analyse (#5, #27): upload a temporary copy, create the `recordings` row, ask /api/analyze,
 * then open the scorecard. "off" means scoring isn't switched on (no analysis service
 * configured): the take is uploaded and kept, nothing failed. Retry repeats only what's left.
 * Cancel stops waiting; the take stays on the phone and the server may still finish, in which
 * case Home links to the scorecard. With `onScored` the caller decides where to go next (the
 * Performance's applause goes on to the Dashboard, #95).
 */
export function useSubmit(take: Take, savedOnDevice: boolean, kind?: Kind | (() => Promise<Kind>), onScored?: (result: AnalyzeResult) => void): Submit {
  const router = useRouter();
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const uploaded = useRef(false);
  const abort = useRef<AbortController | null>(null);

  async function run() {
    setMessage("");
    setFailure(null);
    const controller = new AbortController();
    abort.current = controller;
    try {
      if (!uploaded.current) {
        setPhase("uploading");
        const device = await getDevice();
        // Decided as it's sent: the screen may have been open since last week.
        const sendAs =
          typeof kind === "function"
            ? await kind().catch(() => {
                throw new SubmitError("Couldn't check this week's Performance.", "upload");
              })
            : kind;
        await uploadTake(take, { kind: sendAs, device, savedOnDevice });
        uploaded.current = true;
      }
      setPhase("analysing");
      const result = await requestAnalysis(take.id, controller.signal);
      setPhase("done");
      // Too-short takes land there too: the scorecard shows "Warm-up done".
      if (onScored) onScored(result);
      else router.push(`/scorecard/${take.id}`);
    } catch (e) {
      const err = e instanceof SubmitError ? e : new SubmitError("Something went wrong.", "analyze");
      if (err.step === "cancel") {
        setPhase("cancelled");
        setMessage("Stopped waiting. Your take is saved on this phone, and its scorecard shows up on the Dashboard if it finishes.");
        return;
      }
      // 501, or the 503 "isn't set up" from our route or the service. A 503 from transcription
      // (limit used up) is a real failure.
      if (err.step === "analyze" && (err.status === 501 || err.status === 503) && /switched on|set up/i.test(err.message)) {
        setPhase("off");
        setMessage("Uploaded. Scoring isn't switched on yet, so there's no scorecard for this one.");
        return;
      }
      // The server's copy is gone: Retry has to send it again (the upload and row are upserts).
      if (err.status === 410) uploaded.current = false;
      setPhase("failed");
      setMessage(err.message);
      setFailure(fromSubmit(err.step, err.status, err.message));
    }
  }

  return { phase, message, failure, run: () => void run(), cancel: () => abort.current?.abort() };
}

// Design: Onb-6-Waiting, then Edge-SlowAnalysis after SLOW_S. The analysis is one request, so
// the checklist is paced, not live: rows tick as typical timings pass and the last one waits
// for the real answer.
const METRIC_NAMES = ["Rate of speech", "Pause", "Melody", "Volume", "Tonality"];
const TICK_S = 3;
export const SLOW_S = 30;

export function Waiting({ phase, onCancel }: { phase: "uploading" | "analysing" | "done"; onCancel?: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (phase !== "analysing") return;
    const started = Date.now();
    const id = setInterval(() => setSeconds((Date.now() - started) / 1000), 500);
    return () => clearInterval(id);
  }, [phase]);

  const uploading = phase === "uploading";
  const done = phase === "done" ? METRIC_NAMES.length : uploading ? 0 : Math.min(METRIC_NAMES.length - 1, Math.floor(seconds / TICK_S));
  const slow = phase === "analysing" && seconds >= SLOW_S;

  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10" aria-busy="true">
      <div className="flex-1" />
      <div className="flex flex-col gap-3">
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
          {uploading ? "Sending your take" : "Analysing your take"}
        </p>
        <h1 role="status" className="font-display text-[34px] font-medium leading-[1.15] tracking-[-0.01em]">
          {uploading ? "Sending..." : "Listening back..."}
        </h1>
        <p className="font-voice text-xl italic leading-[1.25]">
          {uploading
            ? "A temporary copy goes up, then gets deleted."
            : slow
              ? "Taking longer than usual. Still on it."
              : "Front row is taking notes."}
        </p>
      </div>
      <ul className="mt-8 flex flex-col border-b border-line" aria-label="Scores being worked out">
        {METRIC_NAMES.map((name, i) => {
          const state = i < done ? "done" : i === done && !uploading ? "working" : "waiting";
          return (
            <li key={name} className="flex items-center gap-3.5 border-t border-line py-3.5">
              <StepDot state={state} />
              <span className={`font-display text-[17px] font-medium leading-none ${state === "waiting" ? "text-ink-2" : ""}`}>
                {name}
                <span className="sr-only">{state === "done" ? ", done" : state === "working" ? ", working" : ""}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex-1" />
      {slow ? (
        <div className="flex flex-col gap-3">
          <div role="status" className="flex items-start gap-2.5 rounded-[14px] border border-line bg-card px-3.5 py-3 text-sm leading-[1.4]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-px shrink-0">
              <circle cx="12" cy="12" r="9.5" />
              <path d="M12 7v5l3 2" />
            </svg>
            Slow network or a busy server. Your recording is saved on this phone.
          </div>
          {onCancel ? (
            <button type="button" onClick={onCancel} className="flex h-[52px] w-full items-center justify-center rounded-full border border-line-strong bg-card text-[15px] font-medium">
              Cancel, keep the recording
            </button>
          ) : (
            // Opened from a link (the scorecard page): nothing to cancel, but never a dead end.
            <Link href="/" className="flex h-[52px] w-full items-center justify-center rounded-full border border-line-strong bg-card text-[15px] font-medium">
              Back to Stage
            </Link>
          )}
        </div>
      ) : (
        <p className="text-[13px] leading-normal text-ink-2">
          {uploading ? "Keep this screen open." : "Usually under 30 seconds. Keep this screen open."}
        </p>
      )}
    </main>
  );
}

function StepDot({ state }: { state: "done" | "working" | "waiting" }) {
  if (state === "done")
    return (
      <span className="flex size-[22px] items-center justify-center rounded-full bg-ink" aria-hidden="true">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    );
  if (state === "working")
    return <span className="size-[22px] rounded-full border-2 border-ink border-r-transparent motion-safe:animate-spin" aria-hidden="true" />;
  return <span className="size-[22px] rounded-full border border-line-strong" aria-hidden="true" />;
}

// Design: Scorecard-Failed. Plain words for what went wrong, and what to do about it.
export function Failed({
  failure,
  onRetry,
  onRerecord,
  top,
  actions,
}: {
  failure: Failure;
  onRetry?: () => void;
  onRerecord?: () => void;
  top?: React.ReactNode;
  actions?: React.ReactNode; // links instead of buttons, where there's no take in hand
}) {
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      {top}
      <div className="flex-1" />
      <div role="alert" className="flex flex-col gap-3.5">
        <span className="flex size-14 items-center justify-center rounded-full bg-error-tint text-error" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M12 7.5v5.5M12 16.5v.01" />
          </svg>
        </span>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">{failure.title}</h1>
        <p className="text-[15px] leading-normal text-ink-2">{failure.body}</p>
        {failure.voice && <p className="font-voice text-xl italic leading-[1.25]">{failure.voice}</p>}
      </div>
      <div className="flex-1" />
      <div className="flex flex-col gap-2.5">
        {actions}
        {failure.signIn && (
          <Link href="/signin" className="flex h-[52px] items-center justify-center rounded-full border border-ink bg-ink text-[15px] font-medium text-on-ink">
            Sign in
          </Link>
        )}
        {failure.toStage && (
          <Link href="/" className="flex h-[52px] items-center justify-center rounded-full border border-ink bg-ink text-[15px] font-medium text-on-ink">
            Back to Stage
          </Link>
        )}
        {failure.retry && onRetry && (
          <button type="button" onClick={onRetry} className="flex h-[52px] items-center justify-center gap-2 rounded-full border border-ink bg-ink text-[15px] font-medium text-on-ink">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />
            </svg>
            Retry
          </button>
        )}
        {(failure.rerecord || !failure.retry) && !failure.toStage && onRerecord && (
          <button type="button" onClick={onRerecord} className="flex h-[52px] items-center justify-center rounded-full border border-line-strong bg-card text-[15px] font-medium">
            {failure.retry ? "Re-record instead" : "Re-record"}
          </button>
        )}
      </div>
    </main>
  );
}

// A short note under the buttons, where a full screen would be too much (Home's last take).
export function SubmitMessage({ submit }: { submit: Submit }) {
  if (submit.phase === "failed" && submit.failure)
    return (
      <div role="alert" className="mb-3 flex gap-2.5 rounded-[14px] bg-error-tint px-4 py-3 text-[13px] text-error">
        <span aria-hidden="true">!</span>
        <p>
          <span className="font-medium">{submit.failure.title}</span> {submit.failure.body}
        </p>
      </div>
    );
  if (submit.phase === "off" || submit.phase === "cancelled")
    return (
      <p role="status" className="mb-3 rounded-[14px] bg-muted px-4 py-3 text-[13px] text-ink-2">
        {submit.message}
      </p>
    );
  return null;
}
