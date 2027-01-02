"use client";

import { useRouter } from "next/navigation";
import { type CSSProperties, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { RecordButton } from "@/components/ui/RecordButton";
import { Applause } from "@/components/stage/Applause";
import { ClosedCurtains, Curtain, House, MicFromBehind, StageFront, TitleCard, Valance } from "@/components/stage/Scene";
import { MicBlocked, UploadVideo } from "@/app/record/RecordScreen";
import { Failed, SLOW_S, useSubmit } from "@/app/record/submit";
import type { AnalyzeResult } from "@/lib/analysis/submit";
import { saveOnDevice, saveRecording } from "@/lib/device/store";
import { MIN_SECONDS, formatShort, formatTimer, type Take } from "@/lib/recorder/take";
import { useRecorder } from "@/lib/recorder/useRecorder";
import {
  BRAVO_HOLD_MS,
  CLOSED_HOLD_MS,
  LEAVE_HOLD_MS,
  LIVE_UI_MS,
  OPENING_MS,
  SCORE_TICK_MS,
  STAND_MS,
  easeInOut,
  easeOut,
  lerp,
  useAfter,
  useProgress,
} from "@/lib/stage/motion";
import { CURTAIN_KEY } from "@/lib/stage/curtainHandoff";

// The weekly Performance (design v2, Perf-2 to Perf-7): closed curtains with the title card,
// curtains up on a lit stage, then the set: 3 to 5 minutes on a prompt. Then the house applauds
// while it's scored, "Bravo.", and on to the Dashboard (#95). Under 30 seconds: take it again.
// Stage plays the closing (Perf-1) before it opens this, and the opening back after leaving.

export type Prompt = { id: string; text: string };

const TARGET_S = 180; // "In range at 3:00"
const NEAR_END_S = 270; // the recorder stops itself at 5:00

type Phase = "closed" | "opening" | "ready" | "live" | "bow" | "leaving" | "left";

/** Development preview only: hold one phase with sample recorder values; `at` holds the opening
 * 0..1; `scoring` holds the applause (steps done, scored or not) instead of sending the take. */
export type PerfPreview = {
  phase: Phase;
  elapsed?: number;
  durationS?: number;
  levels?: number[];
  at?: number;
  scoring?: { done: number; scored: boolean; overall: number | null };
};

// `homeHref`: where leaving goes; the dev preview has its own Stage, which needs no sign-in.
export function PerformanceScreen({
  name,
  week,
  prompts,
  preview,
  homeHref = "/",
}: {
  name: string;
  week: number;
  prompts: Prompt[];
  preview?: PerfPreview;
  homeHref?: string;
}) {
  const router = useRouter();
  const realRec = useRecorder();
  const rec = preview ? previewRecorder(realRec, preview) : realRec;
  const [held, setPhase] = useState<Phase>(preview?.phase ?? "closed");
  const step = preview && held === preview.phase ? preview.phase : held;
  // A video's sound can be the set (#93): picking one goes straight to the bow.
  const [video, setVideo] = useState<Take | null>(null);
  // The recorder decides when a set ends (stop, or the 5:00 hard stop): then it's the bow.
  const phase: Phase = video ? "bow" : step === "live" && rec.status === "stopped" && rec.take ? "bow" : step;
  const set = video ?? rec.take; // the set being bowed for: a video's sound or the live take
  const [promptAt, setPromptAt] = useState(0);
  const [confirmLeave, setConfirmLeave] = useState(false);
  // Each time the screen shows, start from closed curtains. Next keeps it alive (hidden) after you
  // leave, and runs this again when it shows: without the reset it would come back "left" and
  // send you straight back to Stage (#94).
  useLayoutEffect(() => {
    if (preview) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a reset as the screen shows
    setPhase("closed");
    setConfirmLeave(false);
    setVideo(null);
  }, [preview]);
  const prompt = prompts[promptAt % prompts.length];

  const [box, size] = useBoxSize();

  useAfter(phase === "closed" && !preview ? "closed" : null, CLOSED_HOLD_MS, () => setPhase("opening"));
  const held01 = preview?.phase === "opening" ? (preview.at ?? 0.5) : null;
  const openingRun = useProgress(phase === "opening" && held01 === null ? "opening" : null, OPENING_MS);
  const opening = held01 ?? openingRun;
  const standRun = useProgress(phase === "opening" && !preview ? "stand" : null, STAND_MS, () => setPhase((p) => (p === "opening" ? "ready" : p)));
  const stand = held01 ?? standRun;
  const leaving = useProgress(phase === "leaving" ? "leaving" : null, OPENING_MS);
  useAfter(phase === "leaving" && leaving >= 1 ? "left" : null, LEAVE_HOLD_MS, () => {
    try {
      sessionStorage.setItem(CURTAIN_KEY, "1");
    } catch {}
    setPhase("left");
    router.push(homeHref);
  });

  function leave() {
    setConfirmLeave(false);
    // A take you walk away from is dropped, so the next visit starts clean.
    if (rec.status === "recording" || rec.status === "starting" || rec.take) rec.reset();
    setVideo(null);
    setPhase("leaving");
  }


  // A blocked mic shows once the stage is lit, so the curtains still play.
  // With the mic blocked, a video can still be the set.
  if (rec.status === "blocked" && (phase === "ready" || phase === "live")) return <MicBlocked onVideo={setVideo} />;

  // Curtain geometry: closed panels (half the width each) open into tied-back drapes, top to
  // bottom both ways (#97). No floor under them.
  const half = size.w / 2;
  const drapeW = (92 / 390) * size.w;
  const drapeH = size.h;
  const open =
    phase === "opening" ? easeInOut(opening) : phase === "leaving" ? 1 - easeInOut(leaving) : phase === "closed" || phase === "left" ? 0 : 1;
  const rise = phase === "opening" ? easeOut(stand) : phase === "leaving" ? 1 - easeInOut(leaving) : open;
  const closedLook = open <= 0;
  const uiShown = phase === "ready" || phase === "live" || phase === "bow";

  function again() {
    rec.reset();
    setVideo(null);
    setPhase("ready");
  }

  // A set of 30 seconds or more: the house applauds while it's scored, then the Dashboard (#95).
  if (phase === "bow" && set && set.durationS >= MIN_SECONDS)
    return <Ovation key={set.id} take={set} preview={preview?.scoring} onAgain={again} />;

  return (
    <main ref={box} className="relative h-dvh overflow-clip bg-[#120A0E]" aria-label={`Week ${week} performance`}>
      {/* What you see from the stage (#97): the house ahead, the stage's edge, your mic in front. */}
      {closedLook ? (
        <div aria-hidden="true" className="absolute inset-0 bg-paper" />
      ) : (
        <>
          <House height={size.h} />
          <StageFront height={size.h} levels={phase === "live" ? rec.levels.slice(-48) : undefined} />
          <MicFromBehind height={size.h} rise={rise} />
        </>
      )}
      {closedLook ? (
        <>
          <ClosedCurtains />
          <Valance />
        </>
      ) : (
        <>
          <Curtain width={lerp(half, drapeW, open)} height={drapeH} tie={open} z={5} />
          <Curtain width={lerp(half, drapeW, open)} height={drapeH} tie={open} flip z={5} />
          <Valance lit={open} />
          {phase === "opening" && (
            <div aria-hidden="true" className="absolute inset-x-0 top-[300px] z-[8] text-center text-[#FFF7EE]" style={{ opacity: opening < 0.5 ? 1 : Math.max(0, 1 - (stand - 0.5) / 0.5) }}>
              <div className="curtains-up">
                <p className="font-voice text-[34px] italic leading-[1.1]">Curtains up.</p>
                <p className="pt-2 text-[13px] leading-[1.4] text-[#FFF7EE]/70">Lights on you. One breath, then go.</p>
              </div>
            </div>
          )}
        </>
      )}
      {/* Stays through the opening so it can fade out as the curtains part (#119). */}
      {(phase === "closed" || (phase === "opening" && held01 === null)) && <TitleCard name={name} week={week} leaving={phase === "opening"} />}

      {/* The live UI: close, timer, prompt or meter, record. Fades in once the stage is lit.
          Each piece fades by itself (globals.css): while a group fades, the glass inside it can't
          blur the stage behind, so the blur used to snap on at the end. */}
      <div
        className="live-ui absolute inset-0 z-[8] text-[#FFF7EE]"
        data-in={phase === "ready" || undefined}
        style={{ visibility: uiShown ? "visible" : "hidden", "--live-ui": `${LIVE_UI_MS}ms` } as CSSProperties}
      >
        <button
          type="button"
          onClick={() => (phase === "live" ? setConfirmLeave(true) : leave())}
          aria-label="Leave the stage"
          className={`${GLASS} absolute top-16 left-3.5 flex size-11 items-center justify-center rounded-full`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <Timer phase={phase} elapsed={rec.elapsed} take={set} />

        {phase === "ready" && prompt && (
          <PromptCard week={week} prompt={prompt} canShuffle={prompts.length > 1} onShuffle={() => setPromptAt((i) => i + 1)} />
        )}
        {phase === "live" && prompt && <PromptLine prompt={prompt} />}
        {phase === "bow" && set && <ShortSet take={set} onAgain={again} />}

        {(phase === "ready" || phase === "live") && (
          <div data-group className="absolute inset-x-0 bottom-[30px] flex flex-col items-center gap-2.5">
            <span className="rounded-full shadow-[0_0_0_10px_rgba(255,200,61,0.12),0_0_40px_6px_rgba(255,200,61,0.35)]">
              <RecordButton
                size={76}
              state={phase === "live" ? (rec.status === "recording" ? "recording" : "disabled") : rec.status === "checking" || rec.status === "unsupported" ? "disabled" : "idle"}
              label={phase === "live" ? "Finish your set" : "Go live"}
                onClick={() => {
                  if (phase === "live") {
                    if (rec.status === "recording") rec.stop();
                  } else {
                    setPhase("live");
                    rec.start(prompt?.id || null);
                  }
                }}
              />
            </span>
            <span className={`${GLASS} max-w-[calc(100%-48px)] rounded-full px-3 py-[7px] text-center text-xs font-medium leading-[1.3]`} aria-live="polite">
              {rec.status === "unsupported"
                ? "This browser can't record audio. Open Mic Drop in Safari or Chrome."
                : rec.status === "error"
                  ? rec.error
                  : phase === "live"
                    ? rec.status === "starting"
                      ? "Allow the microphone to start."
                      : "Tap to finish your set"
                    : "Tap to go live"}
            </span>
            {phase === "ready" && <UploadVideo onTake={setVideo} onStage />}
          </div>
        )}
      </div>

      {confirmLeave && (
        <div role="alertdialog" aria-label="Leave the stage?" className="absolute inset-x-6 top-[150px] z-[6] rounded-2xl bg-white/95 px-4 py-5 text-center">
          <p className="font-display text-lg font-medium leading-[1.25]">Leave the stage?</p>
          <p className="pt-1.5 text-sm leading-[1.45] text-ink-2">This take stops and won’t be kept.</p>
          <div className="flex flex-col gap-2.5 pt-4">
            <Button onClick={() => setConfirmLeave(false)}>Keep going</Button>
            <Button variant="ghost" onClick={leave}>
              Leave
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}

// The dark glass the controls sit on (design Perf-4, Perf-5).
const GLASS = "border border-white/[0.18] bg-white/10 backdrop-blur-[16px]";

// Perf-4/5: the time on stage in a pill at the top, with a red dot while live.
function Timer({ phase, elapsed, take }: { phase: Phase; elapsed: number; take: Take | null }) {
  const live = phase === "live";
  const seconds = phase === "bow" && take ? take.durationS : live ? elapsed : 0;
  const hint = !live
    ? "Aim for 3 to 5 min"
    : elapsed < TARGET_S
      ? "In range at 3:00"
      : elapsed < NEAR_END_S
        ? "In range"
        : "Stops at 5:00";
  return (
    <div
      className={`${GLASS} absolute top-16 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full px-3.5 py-2`}
      role="timer"
      aria-label={`${live ? "Live, " : ""}${formatShort(seconds)}, ${hint}`}
    >
      {live && <span aria-hidden="true" className="size-[7px] rounded-full bg-[#FF5A4E] shadow-[0_0_8px_#FF5A4E] motion-safe:animate-pulse" />}
      <span className="tabular font-display text-[22px] font-medium leading-none tracking-[0.02em]">{formatTimer(seconds)}</span>
      <span aria-hidden="true" className="h-4 w-px bg-white/25" />
      <span className="whitespace-nowrap text-[11px] leading-[1.2] text-[#FFF7EE]/70">{hint}</span>
    </div>
  );
}

// Perf-4: the prompt in a glass card, with a new one on tap.
function PromptCard({ week, prompt, canShuffle, onShuffle }: { week: number; prompt: Prompt; canShuffle: boolean; onShuffle: () => void }) {
  return (
    <div className={`${GLASS} absolute inset-x-6 top-[124px] rounded-[18px] px-[18px] py-4`}>
      <div className="flex min-h-5 items-center justify-between">
        <p className="text-[10.5px] font-medium uppercase leading-none tracking-[0.12em] text-[#FFF7EE]/70">Week {week} · your set</p>
        {canShuffle && (
          <button type="button" onClick={onShuffle} className="-my-3 -mr-2 inline-flex min-h-11 items-center gap-[5px] px-2 text-xs font-medium leading-none underline-offset-2 hover:underline">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M16 4h4v4M20 4l-7 7M4 20l6.5-6.5M16 20h4v-4M20 20l-5-5M4 4l5 5" />
            </svg>
            New prompt
          </button>
        )}
      </div>
      <p className="pt-2.5 font-display text-xl font-medium leading-[1.3]" aria-live="polite">
        {prompt.text}
      </p>
    </div>
  );
}

// Perf-5: while live the prompt shrinks to one line, out of the way of the audience.
function PromptLine({ prompt }: { prompt: Prompt }) {
  return (
    <div className={`${GLASS} absolute inset-x-6 top-[124px] flex items-baseline gap-2 rounded-[14px] px-3.5 py-2.5`}>
      <span className="whitespace-nowrap text-[10.5px] font-medium uppercase leading-none tracking-[0.1em] text-[#FFF7EE]/70">Your set</span>
      <span className="truncate text-[13px] leading-[1.3]" title={prompt.text}>
        {prompt.text}
      </span>
    </div>
  );
}

// Under 30 seconds there's nothing to score: say so, and take it again.
function ShortSet({ take, onAgain }: { take: Take; onAgain: () => void }) {
  return (
    <>
      <div role="status" className="absolute inset-x-10 top-[150px] rounded-2xl bg-white/95 px-4 py-5 text-center text-ink">
        <p className="font-voice text-[34px] italic leading-[1.05]">Short set!</p>
        <p className="pt-2 text-sm leading-[1.45] text-ink-2">
          {formatShort(take.durationS)} on stage. Scores need at least 30 seconds, so take it again.
        </p>
      </div>
      <div className="absolute inset-x-6 bottom-8 flex flex-col gap-2.5">
        <Button onClick={onAgain}>Take it again</Button>
      </div>
    </>
  );
}

// Perf-6 and Perf-7 (#95): the house on its feet while the take uploads and is scored, the
// checklist ticking off, then "Bravo." and the Dashboard. The take is saved on the phone here.
// If scoring fails, is switched off or you stop waiting, the usual screens take over: no
// applause and then an error.
function Ovation({ take, preview, onAgain }: { take: Take; preview?: PerfPreview["scoring"]; onAgain: () => void }) {
  const router = useRouter();
  const [box, size] = useBoxSize();
  const [result, setResult] = useState<{ overall: number | null } | null>(null);
  const submit = useSubmit(take, saveOnDevice(), "performance", (r) => setResult({ overall: overallOf(r) }));
  const started = useRef(false);
  useEffect(() => {
    if (preview || started.current) return;
    started.current = true;
    if (saveOnDevice()) void saveRecording(take, "performance").catch(() => {});
    submit.run();
  }, [preview, submit, take]);

  const waited = useSecondsWhile(!preview && submit.phase === "analysing");
  const scored = preview ? preview.scored : result !== null;
  const done = preview
    ? preview.done
    : scored
      ? 5
      : submit.phase === "analysing"
        ? Math.min(4, Math.floor((waited * 1000) / SCORE_TICK_MS))
        : 0;
  // Replace, not push: Back from the Dashboard skips this week's spent Performance.
  useAfter(scored && !preview ? "bravo" : null, BRAVO_HOLD_MS, () => router.replace("/dashboard"));

  if (submit.phase === "failed" && submit.failure) return <Failed failure={submit.failure} onRetry={submit.run} onRerecord={onAgain} />;
  if (submit.phase === "off" || submit.phase === "cancelled")
    return (
      <main className="flex min-h-dvh flex-col justify-center gap-4 px-6">
        <p role="status" className="text-[15px] leading-normal">{submit.message}</p>
        <ButtonLink href="/">Back to Stage</ButtonLink>
      </main>
    );

  const drapeW = (92 / 390) * size.w;
  return (
    <main ref={box} className="relative h-dvh overflow-clip bg-[#120A0E]" aria-label="Applause" aria-busy={!scored}>
      <House height={size.h} cheer />
      <StageFront height={size.h} />
      <MicFromBehind height={size.h} rise={1} />
      <Curtain width={drapeW} height={size.h} tie={1} z={5} />
      <Curtain width={drapeW} height={size.h} tie={1} flip z={5} />
      <Valance lit={1} />
      <Applause
        height={size.h}
        width={size.w}
        seconds={take.durationS}
        done={done}
        scored={scored}
        overall={preview ? preview.overall : (result?.overall ?? null)}
        slow={!preview && submit.phase === "analysing" && waited >= SLOW_S}
        onStopWaiting={submit.cancel}
      />
    </main>
  );
}

// Overall = the mean of the scored metrics, as on the scorecard.
function overallOf(result: AnalyzeResult): number | null {
  const rows = Array.isArray(result.scores) ? (result.scores as { score?: unknown }[]) : [];
  const scores = rows.map((r) => r?.score).filter((v): v is number => typeof v === "number");
  if (scores.length === 0) return null;
  return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
}

// Seconds since `on` became true, every half second.
function useSecondsWhile(on: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!on) return;
    const started = Date.now();
    const id = setInterval(() => setSeconds((Date.now() - started) / 1000), 500);
    return () => clearInterval(id);
  }, [on]);
  return seconds;
}

// A screen's size, for curtain geometry in px. A hidden or leaving page can report 0 by 0 for a
// frame: keep the last real size.
function useBoxSize(): [RefObject<HTMLElement | null>, { w: number; h: number }] {
  const box = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (e.contentRect.width > 0 && e.contentRect.height > 0) setSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [box, size];
}

// Sample recorder values for the preview: a set 2:41 in, or a finished 4:12 take.
function previewRecorder(rec: ReturnType<typeof useRecorder>, p: PerfPreview): ReturnType<typeof useRecorder> {
  const levels = p.levels ?? Array.from({ length: 48 }, (_, i) => 0.2 + 0.6 * Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.23)));
  if (p.phase === "live") return { ...rec, status: "recording", elapsed: p.elapsed ?? 161, levels };
  if (p.phase === "bow") {
    const take: Take = { id: "preview", blob: new Blob(), mimeType: "audio/webm", durationS: p.durationS ?? 252, promptId: null, recordedAt: "2026-12-16T19:30:00Z" };
    return { ...rec, status: "stopped", take, stop: () => {}, reset: () => {} };
  }
  return { ...rec, status: "ready" };
}
