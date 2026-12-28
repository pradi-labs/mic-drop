"use client";

import { useEffect, useRef, useState } from "react";
import { StreakMoment } from "@/components/StreakMoment";
import { PaceBars } from "@/components/PaceBars";
import { StoryMoments } from "@/components/StoryMoments";
import { PitchLine } from "@/components/PitchLine";
import { Measured } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { RecordButton } from "@/components/ui/RecordButton";
import { LevelMeter, MicBlocked } from "@/app/record/RecordScreen";
import { Failed } from "@/app/record/submit";
import { SirenGame } from "./SirenGame";
import { TwisterGame, TwisterResult } from "./TwisterGame";
import { fromSubmit, type Failure } from "@/lib/analysis/failure";
import { SubmitError, requestAnalysis, uploadTake } from "@/lib/analysis/submit";
import { saveOnDevice, deleteRecording, getDevice, saveRecording } from "@/lib/device/store";
import { GROUP_LABEL, type ExerciseRow, type Outcome, cue, durationText, outcomeFrom, paceShare } from "@/lib/exercise/model";
import type { Marks } from "@/lib/exercise/rush";
import { roundPaces } from "@/lib/game/rounds";
import { formatShort, type Take } from "@/lib/recorder/take";
import { useRecorder } from "@/lib/recorder/useRecorder";
import { TRIES_PER_DAY } from "@/lib/stage/model";
import { ExerciseBack } from "./ExerciseBack";

/** `label` is the card's heading when it isn't a question to answer ("Today's twister"). */
export type Prompt = { id: string; text: string; label?: string };

/** Where today stands: takes already used of this exercise, and the streak before today. */
export type Today = {
  triesUsed: number;
  streak: number;
  doneToday: boolean;
  twisterStreak?: number; // the tongue twister's own: days in a row up to yesterday
};

const MIN_TAKE_S = 3; // shorter than this is a mis-tap, not an attempt

// Design: Exercise-Intro, Exercise-Recording, Exercise-Pass, Exercise-Fail.
export function ExerciseScreen({ exercise, prompt, today }: { exercise: ExerciseRow; prompt: Prompt | null; today: Today }) {
  const sung = exercise.check_type === "pitch_range";
  const rec = useRecorder({ pitch: sung });
  const recording = rec.status === "recording" || rec.status === "starting";
  // Which take this is today, counting the ones redone on this screen.
  const [used, setUsed] = useState(today.triesUsed);

  const twister = exercise.check_type === "tongue_twister" && prompt ? prompt.text : null;
  const [rounds, setRounds] = useState<number[]>([]); // the twister's "next round" taps, in seconds

  if (rec.status === "blocked") return <MicBlocked />;
  if (rec.status === "stopped" && rec.take)
    return (
      <Check
        key={rec.take.id}
        exercise={exercise}
        take={rec.take}
        track={sung ? rec.pitches : null}
        paces={twister ? roundPaces(twister, rounds, rec.take.durationS) : null}
        tryNumber={used + 1}
        today={today}
        onAgain={() => {
          setUsed((u) => u + 1);
          setRounds([]);
          rec.reset();
        }}
      />
    );

  // The Green Room's games (#136): what you see while recording. The check is the same.
  const stop = () => rec.elapsed >= MIN_TAKE_S && rec.stop();
  const live = rec.status === "recording";
  if (recording && sung) return <SirenGame exercise={exercise} pitches={rec.pitches} elapsed={rec.elapsed} live={live} onStop={stop} />;
  if (recording && twister)
    return <TwisterGame exercise={exercise} text={twister} rounds={rounds} elapsed={rec.elapsed} live={live} onRound={() => setRounds((r) => [...r, rec.elapsed])} onStop={stop} />;

  return (
    <Screen exercise={exercise}>
      {recording ? (
        <Recording
          exercise={exercise}
          prompt={prompt}
          elapsed={rec.elapsed}
          levels={rec.levels}
          live={rec.status === "recording"}
          tryNumber={Math.min(used + 1, TRIES_PER_DAY)}
        />
      ) : (
        <Intro exercise={exercise} prompt={prompt} />
      )}
      <div className="flex-1" />
      <div className="flex flex-col items-center gap-3 pt-6">
        <RecordButton
          state={rec.status === "checking" || rec.status === "unsupported" || rec.status === "starting" ? "disabled" : recording ? "recording" : "idle"}
          onClick={() => (recording ? rec.elapsed >= MIN_TAKE_S && rec.stop() : rec.start(prompt?.id || null))}
        />
        {!recording && (
          <p className={`text-center text-[13px] leading-[1.3] ${rec.status === "error" || rec.status === "unsupported" ? "text-error" : "text-ink-2"}`} aria-live="polite">
            {rec.status === "unsupported"
              ? "This browser can't record audio. Open Mic Drop in Safari or Chrome."
              : rec.status === "error"
                ? rec.error
                : sung
                  ? "Tap and start sirening"
                  : "Tap to start"}
          </p>
        )}
        {recording && (
          <p className="sr-only" aria-live="polite">
            {rec.status === "starting" ? "Allow the microphone to start." : "Recording. Tap to stop when you're done."}
          </p>
        )}
      </div>
    </Screen>
  );
}

/** The frame every exercise screen shares: back on the left, the metric on the right. */
export function Screen({ exercise, children, busy }: { exercise: ExerciseRow; children: React.ReactNode; busy?: boolean }) {
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-8" aria-busy={busy || undefined}>
      <header className="-mx-2.5 flex items-center justify-between gap-2">
        <ExerciseBack />
        <span className="rounded-full border border-coral px-[9px] py-1.5 text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-coral-text">
          {GROUP_LABEL[exercise.metric]}
        </span>
      </header>
      {children}
    </main>
  );
}

// The Siren's demo glide (Exercise-Intro): a picture of the shape, not your voice.
function SirenDemo() {
  return (
    <svg width="100%" height="48" viewBox="0 0 316 48" preserveAspectRatio="none" role="img" aria-label="Demo: the siren glides up and down">
      <rect x="0" y="0" width="316" height="14" fill="var(--color-up-tint)" />
      <rect x="0" y="34" width="316" height="14" fill="var(--color-up-tint)" />
      <line x1="0" y1="24" x2="316" y2="24" stroke="var(--color-line-strong)" strokeWidth="1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      <path
        d="M0 40 C 30 40, 50 6, 80 6 S 130 40, 160 40 S 210 4, 240 5 S 290 38, 316 36"
        fill="none"
        stroke="var(--color-ink-2)"
        strokeWidth="1.8"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function Intro({ exercise, prompt }: { exercise: ExerciseRow; prompt: Prompt | null }) {
  return (
    <>
      <section className="flex flex-col gap-2.5 pt-4">
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
          Exercise · {durationText(exercise.duration_s)}
        </p>
        <h1 className="font-display text-[34px] font-medium leading-[1.15] tracking-[-0.01em]">{exercise.title}</h1>
      </section>
      <ol className="mt-4 border-b border-line">
        {exercise.steps.map((step, i) => (
          <li key={i} className="flex gap-3.5 border-t border-line py-2.5">
            <span className="tabular font-display text-sm font-medium leading-[1.4] text-ink-2">{i + 1}</span>
            <span className="text-[15px] leading-[1.4]">{step}</span>
          </li>
        ))}
      </ol>
      {prompt && (
        <div className="mt-5 rounded-[14px] border border-line bg-card px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">{prompt.label ?? "Your prompt"}</p>
          <p className="mt-2 font-display text-lg font-medium leading-[1.3]">{prompt.text}</p>
        </div>
      )}
      <div className="flex flex-col gap-3 pt-5">
        <p className="text-sm font-medium leading-[1.35]">{exercise.goal.replace(/\.$/, "")}</p>
        {exercise.check_type === "pitch_range" && <SirenDemo />}
      </div>
    </>
  );
}

function Recording({
  exercise,
  prompt,
  elapsed,
  levels,
  live,
  tryNumber,
}: {
  exercise: ExerciseRow;
  prompt: Prompt | null;
  elapsed: number;
  levels: number[];
  live: boolean;
  tryNumber: number;
}) {
  const over = elapsed > exercise.duration_s;
  const timer = (
    <span className={`tabular ${over ? "text-warn" : ""}`} role="timer">
      {formatShort(elapsed)} / {formatShort(exercise.duration_s)}
    </span>
  );
  return (
    <section className="flex flex-1 flex-col pt-5">
      <div className="flex flex-col gap-2.5">
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
          {exercise.title} · {tryNumber} of {TRIES_PER_DAY}
        </p>
        {exercise.script ? (
          <>
            {exercise.check_type === "wpm_band" && <PaceBar share={paceShare(exercise.script, elapsed)} />}
            <div className="flex justify-end text-xs text-ink-2">{timer}</div>
            <p className="whitespace-pre-line font-voice text-[21px] leading-[1.45]">{exercise.script}</p>
          </>
        ) : (
          <h1 className="font-display text-[26px] font-medium leading-[1.2]">{cue(exercise, prompt?.text ?? null)}</h1>
        )}
      </div>
      {!exercise.script && (
        <>
          <div className="flex-1" />
          <div className="flex justify-end pb-2 text-xs leading-none text-ink-2">{timer}</div>
          <LevelMeter levels={levels} live={live} />
        </>
      )}
    </section>
  );
}

// R1: where you should be in the passage at 140 words a minute (plan 1.5).
function PaceBar({ share }: { share: number }) {
  return (
    <div className="flex flex-col gap-1.5 pt-2">
      <div className="relative h-1.5 rounded-full bg-off" role="img" aria-label={`At 140 words a minute you'd be ${Math.round(share * 100)}% through`}>
        <div className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `${share * 100}%` }} />
      </div>
      <p className="text-xs leading-none text-ink-2">Where you should be at 140 words a minute</p>
    </div>
  );
}

type Phase = "sending" | "checking" | "result" | "failed";

/** Save on the device, upload, check, then show pass or fail. */
export function Check({
  exercise,
  take,
  marks,
  track,
  paces = null,
  tryNumber,
  today,
  onAgain,
}: {
  exercise: ExerciseRow;
  take: Take;
  marks?: Marks; // Rush and Land: when each card was tapped, and its words
  track: (number | null)[] | null;
  paces?: number[] | null; // the twister: words a minute in each round
  tryNumber: number;
  today: Today;
  onAgain: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("sending");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [seen, setSeen] = useState(false); // the card-by-card result, before the streak moment
  const uploaded = useRef(false);
  const saved = useRef(false);
  const started = useRef(false);

  async function run() {
    setFailure(null);
    try {
      if (!uploaded.current) {
        setPhase("sending");
        if (saveOnDevice() && !saved.current) {
          saved.current = await saveRecording(take, "exercise").then(() => true, () => false);
        }
        await uploadTake(take, { kind: "exercise", exerciseId: exercise.id, marks, device: await getDevice(), savedOnDevice: saved.current });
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
  // Today's first pass: the streak moment, then Stage (#79). A later pass shows the result.
  // Rush and Land shows its eight cards, or your story, first: they're the point of the exercise. The twister
  // shows its stars first (#136).
  const firstPass = outcome?.passed === true && !today.doneToday;
  const twister = exercise.check_type === "tongue_twister";
  if (phase === "result" && firstPass && (seen || !(outcome.cards || outcome.story || twister))) return <StreakMoment days={today.streak + 1} />;
  if (phase === "result" && outcome?.passed && twister)
    return <TwisterResult exercise={exercise} outcome={outcome} paces={paces} streak={(today.twisterStreak ?? 0) + 1} onDone={firstPass ? () => setSeen(true) : undefined} />;
  if (phase === "result" && outcome)
    return <Result exercise={exercise} outcome={outcome} track={track} tryNumber={tryNumber} today={today} onAgain={again} onDone={firstPass ? () => setSeen(true) : undefined} />;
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
    <Screen exercise={exercise} busy>
      <div className="flex-1" />
      <div className="flex flex-col items-start gap-3" aria-live="polite">
        <RecordButton state="processing" />
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">
          {phase === "sending" ? "Sending your take…" : "Checking…"}
        </h1>
        <p className="text-[15px] leading-normal text-ink-2">
          {seconds >= 30 ? "Taking longer than usual. Hang on, it's still going." : exercise.goal}
        </p>
      </div>
      <div className="flex-1" />
    </Screen>
  );
}

const TRACK_TONE = { true: "up", false: "coral" } as const;

export function Result({
  exercise,
  outcome,
  track = null,
  tryNumber = 1,
  today = { triesUsed: 0, streak: 0, doneToday: false },
  onAgain,
  onDone,
}: {
  exercise: ExerciseRow;
  outcome: Outcome;
  track?: (number | null)[] | null;
  tryNumber?: number;
  today?: Today;
  onAgain: () => void;
  onDone?: () => void; // instead of the link back to Stage
}) {
  const { passed, summary, figure, cards, story, note } = outcome;
  const left = Math.max(0, TRIES_PER_DAY - tryNumber);
  // The streak counts today once, however many passes.
  const day = today.doneToday ? Math.max(1, today.streak) : today.streak + 1;
  const voiced = track?.some((p) => p != null);
  return (
    <Screen exercise={exercise}>
      <section className="flex flex-col items-start gap-3.5 pt-6" role="status">
        {passed === true ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-up-tint px-2.5 py-[7px] text-[13px] font-medium leading-none text-up">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Passed
          </span>
        ) : (
          <span className="rounded-full bg-muted px-2.5 py-[7px] text-[13px] font-medium leading-none">
            {passed === false ? `Not yet · try ${Math.min(tryNumber, TRIES_PER_DAY)} of ${TRIES_PER_DAY}` : "Not checked"}
          </span>
        )}
        <h1 className="font-voice text-[30px] italic leading-[1.25]">
          {passed === true ? `Nailed it. Day ${day}.` : passed === false ? (left ? "So close. One more take?" : "So close. Tomorrow’s yours.") : "Let’s try that again."}
        </h1>
      </section>
      {figure ? (
        <div className="flex flex-col gap-2.5 pt-7">
          <p className="flex items-baseline gap-2.5">
            <span className="tabular font-display text-[56px] font-medium leading-none tracking-[-0.02em]">{figure.number}</span>
            <span className="text-[15px] leading-[1.3] text-ink-2">{figure.unit}</span>
          </p>
          <p className="tabular flex flex-wrap items-center gap-1 text-sm leading-[1.3] text-ink-2">
            {figure.goal} · <Measured />
          </p>
          {figure.tip && <p className="pt-2 text-[15px] leading-[1.4]">{figure.tip}</p>}
        </div>
      ) : (
        summary && <p className="pt-7 font-display text-xl font-medium leading-[1.3]">{summary}</p>
      )}
      {cards && (
        <div className="pt-7">
          <PaceBars rows={cards} note={note} />
        </div>
      )}
      {story && (
        <div className="pt-7">
          <StoryMoments lines={story} />
        </div>
      )}
      {voiced && passed !== null && (
        <div className="pt-5">
          <PitchLine track={track!} tone={TRACK_TONE[String(passed) as "true" | "false"]} height={64} zones label="Your siren pitch line" />
        </div>
      )}
      <div className="flex-1" />
      <div className="flex flex-col gap-2.5 pt-6">
        {passed === true && onDone ? (
          <Button onClick={onDone}>Done for today</Button>
        ) : passed === true ? (
          <ButtonLink href="/">Done for today, back to Stage</ButtonLink>
        ) : passed === false && !left ? (
          <>
            <ButtonLink href="/">Back to Stage</ButtonLink>
            <p role="note" className="text-center text-[13px] leading-normal text-ink-2">
              That’s {TRIES_PER_DAY} tries today. The streak picks up with tomorrow’s pass.
            </p>
          </>
        ) : (
          <>
            <Button onClick={onAgain}>{passed === false ? "One more take" : "Try again"}</Button>
            {passed === false && (
              <p role="note" className="text-center text-[13px] leading-normal text-ink-2">
                The streak needs a pass. You have {left} {left === 1 ? "try" : "tries"} left today.
              </p>
            )}
          </>
        )}
      </div>
    </Screen>
  );
}
