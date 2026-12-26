"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MicIcon } from "@/components/MicIcon";
import { AudioPlayer } from "@/app/record/AudioPlayer";
import { LevelMeter, MicBlocked } from "@/app/record/RecordScreen";
import { BackLink } from "@/components/BackLink";
import { Failed } from "@/app/record/submit";
import { fromSubmit, type Failure } from "@/lib/analysis/failure";
import { SubmitError, requestAnalysis, requestEmotionScore, uploadTake } from "@/lib/analysis/submit";
import { getDevice, saveOnDevice, saveRecording } from "@/lib/device/store";
import { localDate } from "@/lib/home/model";
import {
  MIN_TAKE_S,
  STOP_AT_S,
  TARGET_TEXT,
  overall,
  pickTrial,
  scoreFailure,
  sessionFrom,
  steps,
  type Emotion,
  type SessionState,
  type Sentence,
  type Step,
  type TakePhase,
  type Trial,
} from "@/lib/range/model";
import { formatShort, type Take } from "@/lib/recorder/take";
import { useRecorder } from "@/lib/recorder/useRecorder";
import { createClient } from "@/lib/supabase/client";
import { dataChanged } from "@/lib/tabCache";

const button = "flex h-[52px] w-full items-center justify-center gap-2 rounded-full border px-[22px] text-[15px] font-medium";
const primary = `${button} border-ink bg-ink text-on-ink`;
const ghost = `${button} border-line-strong bg-card text-ink`;
const kicker = "text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2";

/** One take's upload and measurement, running in the background while the next is recorded. */
type Job = { take: Take; phase: TakePhase; failure: Failure | null; uploaded: boolean };

const SILENT: Failure = {
  title: "We couldn’t hear you.",
  body: "This take had almost no speech in it. Record it again, a little closer to the mic.",
  retry: false,
  rerecord: true,
};

function failureOf(e: unknown): Failure {
  const err = e instanceof SubmitError ? e : new SubmitError("Something went wrong.", "analyze");
  if (err.status === 422 && /hear you/i.test(err.message)) return SILENT;
  return fromSubmit(err.step, err.status, err.message);
}

// Design: Exercise-Intro, Exercise-Recording and Exercise-Pass, for 4 takes in a row.
export function RangeScreen({
  emotions,
  sentences,
  seed,
  timeZone,
}: {
  emotions: Emotion[];
  sentences: Sentence[];
  seed: number;
  timeZone: string | null;
}) {
  const router = useRouter();
  const rec = useRecorder();
  const [trial, setTrial] = useState<Trial>(() => pickTrial(emotions, sentences, seed));
  const [started, setStarted] = useState(false); // past the intro
  const [step, setStep] = useState(0); // 0 is neutral, 1 to 3 the emotions, 4 the finish
  const [redoing, setRedoing] = useState(false); // a redo from the finish screen goes back there
  const [jobs, setJobs] = useState<(Job | undefined)[]>([]);
  const [session, setSession] = useState<SessionState | null>(null);
  const sessionId = useRef<string | null>(null);
  const created = useRef<Promise<string> | null>(null);
  const list = steps(trial);
  const recording = rec.status === "recording" || rec.status === "starting";

  // Recording stops on its own at STOP_AT_S: three sentences never need more.
  useEffect(() => {
    if (rec.status === "recording" && rec.elapsed >= STOP_AT_S) rec.stop();
  }, [rec, rec.elapsed, rec.status]);

  const update = useCallback((i: number, takeId: string, change: Partial<Job>) => {
    setJobs((all) => {
      const job = all[i];
      if (!job || job.take.id !== takeId) return all; // a redo replaced this take
      const next = [...all];
      next[i] = { ...job, ...change };
      return next;
    });
  }, []);

  /** The session row, created once with the first upload: the browser may only start it. */
  const ensureSession = useCallback((): Promise<string> => {
    if (!created.current) {
      const id = crypto.randomUUID();
      created.current = (async () => {
        const supabase = createClient();
        const { error } = await supabase.from("emotion_sessions").insert({
          id,
          sentence_ids: trial.sentences.map((s) => s.id),
          emotions: trial.emotions.map((e) => e.id),
          local_date: localDate(timeZone),
        });
        if (error && error.code !== "23505") throw new SubmitError(error.message, "row");
        dataChanged();
        sessionId.current = id;
        return id;
      })();
      created.current.catch(() => (created.current = null)); // let the next take try again
    }
    return created.current;
  }, [trial, timeZone]);

  const send = useCallback(
    async (i: number, job: Job) => {
      const { take } = job;
      update(i, take.id, { phase: job.uploaded ? "measuring" : "sending", failure: null });
      try {
        const sid = await ensureSession();
        if (!job.uploaded) {
          const saved = saveOnDevice() && (await saveRecording(take, "emotion").then(() => true, () => false));
          await uploadTake(take, { kind: "emotion", emotion: { sessionId: sid, emotion: list[i].id }, device: await getDevice(), savedOnDevice: saved });
          update(i, take.id, { phase: "measuring", uploaded: true });
        }
        const s = sessionFrom(await requestAnalysis(take.id));
        update(i, take.id, { phase: "done" });
        if (s) setSession(s);
      } catch (e) {
        const err = e instanceof SubmitError ? e : null;
        update(i, take.id, { phase: "failed", failure: failureOf(e), ...(err?.status === 410 ? { uploaded: false } : {}) });
      }
    },
    [ensureSession, list, update],
  );

  // A finished recording starts its upload at once, while you listen back.
  const take = rec.status === "stopped" ? rec.take : null;
  useEffect(() => {
    if (!take || step > 3) return;
    const job: Job = { take, phase: "sending", failure: null, uploaded: false };
    setJobs((all) => {
      if (all[step]?.take.id === take.id) return all;
      const next = [...all];
      next[step] = job;
      return next;
    });
    void send(step, job);
    // Once per take.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take?.id]);

  // All 4 measured: the last take's run usually scored the session. If not, ask for it.
  const where = overall([0, 1, 2, 3].map((i) => jobs[i]?.phase), session);
  const asking = useRef(false);
  const askScore = useCallback(async () => {
    if (asking.current || !sessionId.current) return;
    asking.current = true;
    try {
      const s = (await requestEmotionScore(sessionId.current)) as unknown as SessionState;
      setSession(s);
      if (s.status === "scoring") setTimeout(() => void askScore(), 3000); // another run has it
    } catch (e) {
      setSession((cur) => ({ ...(cur as SessionState), status: "failed", error: failureOf(e).title }));
    } finally {
      asking.current = false;
    }
  }, []);
  useEffect(() => {
    if (step === 4 && where === "scoring") void askScore();
  }, [askScore, step, where]);
  useEffect(() => {
    if (step === 4 && where === "done" && sessionId.current) router.replace(`/range/${sessionId.current}`);
  }, [router, step, where]);

  function next() {
    rec.reset();
    setStep(redoing ? 4 : step + 1);
    setRedoing(false);
  }

  function redo(i: number) {
    rec.reset();
    setRedoing(true);
    setStep(i);
  }

  if (rec.status === "blocked") return <MicBlocked />;

  if (!emotions.length || !sentences.length)
    return (
      <Failed
        top={<Top />}
        failure={{ title: "Not ready yet.", body: "Emotion range is still being set up. Check back soon.", retry: false, rerecord: false }}
        actions={<Link href="/" className={ghost}>Back to Home</Link>}
      />
    );

  if (step === 4)
    return (
      <Finish
        where={where}
        list={list}
        jobs={jobs}
        session={session}
        onRetryTake={(i) => jobs[i] && void send(i, jobs[i])}
        onRedo={redo}
        onRetryScore={() => {
          setSession((s) => (s ? { ...s, status: "scoring" } : s));
          void askScore();
        }}
      />
    );

  if (!started)
    return (
      <Intro
        trial={trial}
        onNewTrial={() => setTrial(pickTrial(emotions, sentences, trial.seed + 1))}
        onStart={() => setStarted(true)}
      />
    );

  const current = list[step];
  if (rec.status === "stopped" && rec.take)
    return (
      <Review
        step={current}
        index={step}
        take={rec.take}
        job={jobs[step]}
        last={step === 3 || redoing}
        onRedo={() => rec.reset()}
        onRetry={() => jobs[step] && void send(step, jobs[step])}
        onNext={next}
      />
    );

  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      <Top />
      <section className="flex flex-1 flex-col gap-4 pt-4">
        <div className="flex items-baseline justify-between">
          <p className={kicker}>Take {step + 1} of 4</p>
          <span className={`font-display text-base font-medium tabular-nums ${rec.elapsed > 20 ? "text-warn" : ""}`} role="timer">
            {formatShort(rec.elapsed)} <span className="text-ink-2">/ {formatShort(STOP_AT_S)}</span>
          </span>
        </div>
        <StepCue step={current} />
        <Sentences trial={trial} />
        <div className="flex-1" />
        <LevelMeter levels={rec.levels} live={rec.status === "recording"} />
      </section>
      <div className="flex flex-col items-center gap-3 pt-6">
        <button
          type="button"
          onClick={() => (recording ? rec.elapsed >= MIN_TAKE_S && rec.stop() : rec.start(null))}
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
                    ? "Read all three sentences…"
                    : "Tap to stop when you're done."
                  : `Tap to start. ${TARGET_TEXT}`}
        </p>
      </div>
    </main>
  );
}

function Top() {
  return (
    <header className="-mx-2.5 flex items-center">
      <BackLink />
    </header>
  );
}

function Sentences({ trial }: { trial: Trial }) {
  return (
    <div className="flex flex-col gap-2.5">
      {trial.sentences.map((s) => (
        <p key={s.id} className="font-voice text-[21px] leading-[1.4]">
          {s.text}
        </p>
      ))}
    </div>
  );
}

function StepCue({ step }: { step: Step }) {
  // "Angry: clipped, louder..." shows as the name, then the rest of the line.
  const [, rest] = step.cue.split(/:\s(.+)/);
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">{step.label}</h1>
      <p className="text-[15px] leading-normal text-ink-2">{rest ? rest[0].toUpperCase() + rest.slice(1) : step.cue}</p>
    </div>
  );
}

function Intro({ trial, onNewTrial, onStart }: { trial: Trial; onNewTrial: () => void; onStart: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      <Top />
      <section className="flex flex-col gap-4 pt-4">
        <div className="flex flex-col gap-1.5">
          <p className={kicker}>Exercise · About 2 min</p>
          <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">Emotion range</h1>
        </div>
        <ol className="flex flex-col gap-3">
          {["Read the three sentences in a flat, neutral voice.", "Read them again for each emotion, following its cue.", "Make each one sound clearly different from the others."].map((s, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-normal">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-3 rounded-[14px] border border-line bg-card px-4 py-3.5">
          <p className={kicker}>Your sentences</p>
          <Sentences trial={trial} />
          <p className={kicker}>Then read them</p>
          <div className="flex flex-wrap gap-2">
            {trial.emotions.map((e) => (
              <span key={e.id} className="rounded-full bg-muted px-3 py-1.5 text-[13px] font-medium">
                {e.label}
              </span>
            ))}
          </div>
        </div>
        <p className="text-[13px] font-medium leading-[1.35]">Goal: a Range score of 6 or more out of 10.</p>
      </section>
      <div className="flex-1" />
      <div className="flex flex-col gap-2.5 pt-6">
        <button type="button" onClick={onStart} className={primary}>
          Start with the neutral take
        </button>
        <button type="button" onClick={onNewTrial} className={ghost}>
          New trial
        </button>
      </div>
    </main>
  );
}

function JobLine({ job }: { job: Job | undefined }) {
  if (!job) return null;
  const text =
    job.phase === "sending" ? "Sending…" : job.phase === "measuring" ? "Measuring…" : job.phase === "done" ? "Measured" : job.failure?.title;
  return (
    <p className={`text-[13px] leading-[1.3] ${job.phase === "failed" ? "text-error" : "text-ink-2"}`} aria-live="polite">
      {text}
    </p>
  );
}

function Review({
  step,
  index,
  take,
  job,
  last,
  onRedo,
  onRetry,
  onNext,
}: {
  step: Step;
  index: number;
  take: Take;
  job: Job | undefined;
  last: boolean;
  onRedo: () => void;
  onRetry: () => void;
  onNext: () => void;
}) {
  const failed = job?.phase === "failed";
  // A take that can't be read has to be redone; one that couldn't be sent can still go later.
  const mustRedo = failed && !!job?.failure && !job.failure.retry;
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      <Top />
      <section className="flex flex-col gap-4 pt-4">
        <p className={kicker}>Take {index + 1} of 4 · {step.label}</p>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">Listen back</h1>
        <p className="text-[15px] leading-normal text-ink-2">Did it sound {index === 0 ? "flat and neutral" : step.label.toLowerCase()}? Redo it if not.</p>
        <AudioPlayer take={take} />
        <JobLine job={job} />
        {failed && job?.failure && <p className="text-[13px] leading-[1.35] text-ink-2">{job.failure.body}</p>}
      </section>
      <div className="flex-1" />
      <div className="flex flex-col gap-2.5 pt-6">
        {!mustRedo && (
          <button type="button" onClick={onNext} className={primary}>
            {last ? "Finish" : "Next emotion"}
          </button>
        )}
        {failed && job?.failure?.retry && (
          <button type="button" onClick={onRetry} className={ghost}>
            Retry sending
          </button>
        )}
        <button type="button" onClick={onRedo} className={mustRedo ? primary : ghost}>
          Redo this take
        </button>
      </div>
    </main>
  );
}

function Finish({
  where,
  list,
  jobs,
  session,
  onRetryTake,
  onRedo,
  onRetryScore,
}: {
  where: ReturnType<typeof overall>;
  list: Step[];
  jobs: (Job | undefined)[];
  session: SessionState | null;
  onRetryTake: (i: number) => void;
  onRedo: (i: number) => void;
  onRetryScore: () => void;
}) {
  if (where === "score-failed") {
    const f = scoreFailure(session?.error ?? null);
    return <Failed top={<Top />} failure={{ ...f, retry: true, rerecord: false }} onRetry={onRetryScore} />;
  }
  if (where === "take-failed") {
    const failed = jobs.filter((j) => j?.phase === "failed").length;
    return (
      <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
        <Top />
        <section className="flex flex-col gap-4 pt-4" role="alert">
          <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">
            {failed === 1 ? "One take needs another go." : `${failed} takes need another go.`}
          </h1>
          <p className="text-[15px] leading-normal text-ink-2">
            {failed === 4 ? "None of them went through yet." : `${4 - failed} of 4 are measured.`} Fix {failed === 1 ? "this one" : "these"} and
            it scores all four.
          </p>
          <ul className="flex flex-col gap-2.5">
            {list.map((s, i) => {
              const job = jobs[i];
              return (
                <li key={s.id} className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[15px] font-medium">{s.label}</span>
                    <JobLine job={job} />
                  </div>
                  {job?.phase === "failed" && (
                    <button
                      type="button"
                      onClick={() => (job.failure?.retry ? onRetryTake(i) : onRedo(i))}
                      className="h-10 shrink-0 rounded-full border border-ink bg-ink px-4 text-[13px] font-medium text-on-ink"
                    >
                      {job.failure?.retry ? "Retry" : "Redo"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    );
  }
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10" aria-busy="true">
      <Top />
      <div className="flex-1" />
      <div className="flex flex-col gap-3" aria-live="polite">
        <span className="size-8 animate-spin rounded-full border-[3px] border-off border-t-ink" aria-hidden="true" />
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">
          {where === "waiting" ? "Measuring your takes…" : where === "done" ? "Scored." : "Scoring your range…"}
        </h1>
        <p className="text-[15px] leading-normal text-ink-2">Comparing each emotion with your neutral take.</p>
      </div>
      <div className="flex-1" />
    </main>
  );
}
