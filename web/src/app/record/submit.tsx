"use client";

import { useRef, useState } from "react";
import { getDevice } from "@/lib/device/store";
import { SubmitError, requestAnalysis, uploadTake, type AnalyzeResult } from "@/lib/analysis/submit";
import { formatShort, type Take } from "@/lib/recorder/take";

// Analyse, shared by the Record screen and Last take on Home.

export type SubmitPhase = "idle" | "uploading" | "analysing" | "done" | "off" | "failed";
export type Submit = { phase: SubmitPhase; message: string; result: AnalyzeResult | null; run: () => void };

/**
 * Analyse (#5): upload a temporary copy, create the `recordings` row, then ask /api/analyze.
 * "off" means scoring isn't switched on yet (no analysis service configured, or the service's
 * stub): the take is uploaded and kept, nothing failed. Retry repeats only what's left.
 */
export function useSubmit(take: Take, savedOnDevice: boolean): Submit {
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const uploaded = useRef(false);

  async function run() {
    setMessage("");
    try {
      if (!uploaded.current) {
        setPhase("uploading");
        const device = await getDevice();
        await uploadTake(take, { device, savedOnDevice });
        uploaded.current = true;
      }
      setPhase("analysing");
      setResult(await requestAnalysis(take.id));
      setPhase("done");
    } catch (e) {
      const err = e instanceof SubmitError ? e : new SubmitError("Something went wrong.", "analyze");
      if (err.step === "analyze" && (err.status === 501 || err.status === 503)) {
        setPhase("off");
        setMessage("Uploaded. Scoring isn't switched on yet, so there's no scorecard for this one.");
        return;
      }
      setPhase("failed");
      setMessage(
        err.step === "auth"
          ? err.message
          : err.step === "upload" || err.step === "row"
            ? `Upload failed: ${err.message}`
            : err.message,
      );
    }
  }

  return { phase, message, result, run: () => void run() };
}

export function Waiting({ phase }: { phase: "uploading" | "analysing" }) {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-3 px-6 pb-10" aria-busy="true">
      <span className="size-3 rounded-full bg-spotlight motion-safe:animate-pulse" aria-hidden="true" />
      <h1 className="font-voice text-[30px] italic leading-[1.2]" role="status">
        {phase === "uploading" ? "Sending your take..." : "Listening back..."}
      </h1>
      <p className="text-[15px] leading-normal text-ink-2">
        {phase === "uploading"
          ? "A temporary copy goes up for scoring, then gets deleted."
          : "This takes up to about 30 seconds. Keep this screen open."}
      </p>
    </main>
  );
}

export function SubmitMessage({ submit }: { submit: Submit }) {
  if (submit.phase === "failed")
    return (
      <div role="alert" className="mb-3 flex gap-2.5 rounded-[14px] bg-error-tint px-4 py-3 text-[13px] text-error">
        <span aria-hidden="true">!</span>
        <p>
          <span className="font-medium">Couldn&rsquo;t score this one.</span> {submit.message} Your
          take is still on this device.
        </p>
      </div>
    );
  if (submit.phase === "off")
    return (
      <p role="status" className="mb-3 rounded-[14px] bg-muted px-4 py-3 text-[13px] text-ink-2">
        {submit.message}
      </p>
    );
  if (submit.phase === "done") {
    const d = submit.result?.duration_s;
    return (
      <p role="status" className="mb-3 rounded-[14px] bg-up-tint px-4 py-3 text-[13px] text-up">
        Analysed{typeof d === "number" ? `: the server measured ${formatShort(d)}` : ""}. The full
        scorecard arrives with Thursday&rsquo;s build.
      </p>
    );
  }
  return null;
}

