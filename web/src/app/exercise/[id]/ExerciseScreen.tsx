"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MicIcon } from "@/components/MicIcon";
import { BackLink, LevelMeter, MicBlocked } from "@/app/record/RecordScreen";
import { Failed } from "@/app/record/submit";
import { fromSubmit, type Failure } from "@/lib/analysis/failure";
import { SubmitError, requestAnalysis, uploadTake } from "@/lib/analysis/submit";
import { SAVE_ON_DEVICE, deleteRecording, getDevice, saveRecording } from "@/lib/device/store";
import { type ExerciseRow, type Outcome, cue, durationText, outcomeFrom, paceShare } from "@/lib/exercise/model";
import { formatShort, type Take } from "@/lib/recorder/take";
import { useRecorder } from "@/lib/recorder/useRecorder";
import { LABEL } from "@/lib/scorecard/model";

export type Prompt = { id: string; text: string };

const MIN_TAKE_S = 3; // shorter than this is a mis-tap, not an attempt

const button = "flex h-[52px] w-full items-center justify-center gap-2 rounded-full border px-[22px] text-[15px] font-medium";
const primary = `${button} border-ink bg-ink text-on-ink`;
const ghost = `${button} border-line-strong bg-card text-ink`;

// Design: Exercise-Intro, Exercise-Recording, Exercise-Pass, Exercise-Fail.
export function ExerciseScreen({ exercise, prompt }: { exercise: ExerciseRow; prompt: Prompt | null }) {
  const rec = useRecorder();
  const recording = rec.status === "recording" || rec.status === "starting";

  if (rec.status === "blocked") return <MicBlocked />;
  if (rec.status === "stopped" && rec.take)
    return <Check key={rec.take.id} exercise={exercise} take={rec.take} onAgain={rec.reset} />;

  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      <Top exercise={exercise} />
      {recording ? (
        <Recording exercise={exercise} prompt={prompt} elapsed={rec.elapsed} levels={rec.levels} live={rec.status === "recording"} />
      ) : (
        <Intro exercise={exercise} prompt={prompt} />
      )}
      <div className="flex-1" />
      <div className="flex flex-col items-center gap-3 pt-6">
        <button
          type="button"
          onClick={() => (recording ? rec.elapsed >= MIN_TAKE_S && rec.stop() : rec.start(prompt?.id || null))}
          disabled={rec.status === "checking" || rec.status === "unsupported" || rec.status === "starting"}
          aria-label={recording ? "Stop recording" : "Start recording"}
          className={`flex size-[88px] items-center justify-center rounded-full bg-spotlight disabled:opacity-50 ${
            recording ? "motion-safe:animate-[record-pulse_1.6s_ease-out_infinite] shadow-[0_0_0_10px_rgba(255,200,61,0.28)]" : ""
          }`}
        >
          {recording ? <span className="size-[26px] rounded-md bg-ink" aria-hidden="true" /> : <MicIcon size={30} />}
        </button>
        <p className={`text-center text-[13px] leading-[1.3] ${rec.status === "error" || rec.status === "unsupported" ? "text-error" : "text-ink-2"}`} aria-live="polite">
          {rec.status === "unsupported"
            ? "This browser can't record audio. Open Mic Drop in Safari or Chrome."
            : rec.status === "error"
              ? rec.error
              : rec.status === "starting"
                ? "Allow the microphone to start."
                : recording
                  ? rec.elapsed < MIN_TAKE_S
                    ? "Recording…"
                    : "Tap to stop when you're done."
                  : "Tap to start"}
        </p>
      </div>
    </main>
  );
}

function Top({ exercise }: { exercise: ExerciseRow }) {
  return (
    <header className="-mx-2.5 flex items-center justify-between">
      <BackLink />
      <span className="pr-2.5 text-xs leading-none text-ink-2">{LABEL[exercise.metric]}</span>
    </header>
  );
}

export function Intro({ exercise, prompt }: { exercise: ExerciseRow; prompt: Prompt | null }) {
  return (
    <section className="flex flex-col gap-4 pt-4">
      <div className="flex flex-col gap-1.5">
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
          Exercise · {durationText(exercise.duration_s)}
        </p>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">{exercise.title}</h1>
      </div>
      <ol className="flex flex-col gap-3">
        {exercise.steps.map((step, i) => (
          <li key={i} className="flex gap-3 text-[15px] leading-normal">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      {prompt && (
        <div className="rounded-[14px] border border-line bg-card px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">Your prompt</p>
          <p className="mt-2 font-display text-lg font-medium leading-[1.3]">{prompt.text}</p>
        </div>
      )}
      <p className="text-[13px] font-medium leading-[1.35]">{exercise.goal}</p>
    </section>
  );
}

function Recording({
  exercise,
  prompt,
  elapsed,
  levels,
  live,
}: {
  exercise: ExerciseRow;
  prompt: Prompt | null;
  elapsed: number;
  levels: number[];
  live: boolean;
}) {
  const over = elapsed > exercise.duration_s;
  return (
    <section className="flex flex-1 flex-col gap-4 pt-4">
      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-[22px] font-medium leading-[1.15]">{exercise.title}</h1>
        <span className={`font-display text-base font-medium tabular-nums ${over ? "text-warn" : ""}`} role="timer">
          {formatShort(elapsed)} <span className="text-ink-2">/ {formatShort(exercise.duration_s)}</span>
        </span>
      </div>
      {exercise.script ? (
        <>
          {exercise.check_type === "wpm_band" && <PaceBar share={paceShare(exercise.script, elapsed)} />}
          <p className="whitespace-pre-line font-voice text-[21px] leading-[1.45]">{exercise.script}</p>
        </>
      ) : (
        <>
          <p className="font-display text-[22px] font-medium leading-[1.3]">{cue(exercise, prompt?.text ?? null)}</p>
          <div className="flex-1" />
          <LevelMeter levels={levels} live={live} />
        </>
      )}
    </section>
  );
}

// R1: where you should be in the passage at 140 words a minute (plan 1.5).
function PaceBar({ share }: { share: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative h-1.5 rounded-full bg-off" role="img" aria-label={`At 140 words a minute you'd be ${Math.round(share * 100)}% through`}>
        <div className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `${share * 100}%` }} />
      </div>
      <p className="text-xs leading-none text-ink-2">Where you should be at 140 words a minute</p>
    </div>
  );
}

type Phase = "sending" | "checking" | "result" | "failed";

/** Save on the device, upload, check, then show pass or fail. */
function Check({ exercise, take, onAgain }: { exercise: ExerciseRow; take: Take; onAgain: () => void }) {
  const [phase, setPhase] = useState<Phase>("sending");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const uploaded = useRef(false);
  const saved = useRef(false);
  const started = useRef(false);

  async function run() {
    setFailure(null);
    try {
      if (!uploaded.current) {
        setPhase("sending");
        if (SAVE_ON_DEVICE && !saved.current) {
          saved.current = await saveRecording(take, "exercise").then(() => true, () => false);
        }
        await uploadTake(take, { kind: "exercise", exerciseId: exercise.id, device: await getDevice(), savedOnDevice: saved.current });
        uploaded.current = true;
      }
      setPhase("checking");
      setOutcome(outcomeFrom(await requestAnalysis(take.id)));
      setPhase("result");
    } catch (e) {
      const err = e instanceof SubmitError ? e : new SubmitError("Something went wrong.", "analyze");
      if (err.status === 410) uploaded.current = false;
      setFailure(fromSubmit(err.step, err.status, err.message));
      setPhase("failed");
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run();
    // Runs once per take; run() reads refs, so a retry calls it directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function again() {
    // A take you redo was never a pass: don't keep it on the device.
    if (outcome?.passed !== true) void deleteRecording(take.id);
    onAgain();
  }

  if (phase === "failed" && failure)
    return <Failed failure={failure} onRetry={() => void run()} onRerecord={again} />;
  if (phase === "result" && outcome) return <Result exercise={exercise} outcome={outcome} onAgain={again} />;
  return <Checking exercise={exercise} phase={phase} />;
}

function Checking({ exercise, phase }: { exercise: ExerciseRow; phase: Phase }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setSeconds((Date.now() - t0) / 1000), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10" aria-busy="true">
      <Top exercise={exercise} />
      <div className="flex-1" />
      <div className="flex flex-col gap-3" aria-live="polite">
        <span className="size-8 animate-spin rounded-full border-[3px] border-off border-t-ink" aria-hidden="true" />
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">
          {phase === "sending" ? "Sending your take…" : "Checking…"}
        </h1>
        <p className="text-[15px] leading-normal text-ink-2">
          {seconds >= 30 ? "Taking longer than usual. Hang on, it's still going." : exercise.goal}
        </p>
      </div>
      <div className="flex-1" />
    </main>
  );
}

export function Result({ exercise, outcome, onAgain }: { exercise: ExerciseRow; outcome: Outcome; onAgain: () => void }) {
  const { passed, summary } = outcome;
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <Top exercise={exercise} />
      <div className="flex-1" />
      <section className="flex flex-col gap-3.5" role="status">
        {passed === true ? (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-up-tint px-3 py-1.5 text-[13px] font-medium text-up">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Passed
          </span>
        ) : (
          <span className="self-start rounded-full bg-muted px-3 py-1.5 text-[13px] font-medium">
            {passed === false ? "Not yet" : "Not checked"}
          </span>
        )}
        <h1 className="font-voice text-[32px] italic leading-[1.15]">
          {passed === true ? "Nailed it." : passed === false ? "So close. One more take?" : "Let’s try that again."}
        </h1>
        {summary && <p className="font-display text-xl font-medium leading-[1.3]">{summary}</p>}
        <p className="text-[13px] leading-[1.35] text-ink-2">
          {exercise.title} · <span className="uppercase tracking-[0.06em]">Measured</span>
        </p>
      </section>
      <div className="flex-1" />
      <div className="flex flex-col gap-2.5">
        {passed === true ? (
          <>
            <Link href="/record" className={primary}>
              Done, on to today’s take
            </Link>
            <Link href="/" className={ghost}>
              Back to Home
            </Link>
          </>
        ) : (
          <>
            <button type="button" onClick={onAgain} className={primary}>
              {passed === false ? "One more take" : "Try again"}
            </button>
            <Link href="/" className={ghost}>
              Back to Home
            </Link>
            {passed === false && <p className="pt-1 text-center text-[13px] text-ink-2">The streak needs a pass.</p>}
          </>
        )}
      </div>
    </main>
  );
}
