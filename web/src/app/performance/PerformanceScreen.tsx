"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { RecordButton } from "@/components/ui/RecordButton";
import {
  Backstage,
  ClosedCurtains,
  ClosedFloor,
  Curtain,
  MicStand,
  StageFloor,
  TitleCard,
  Valance,
} from "@/components/stage/Scene";
import { MicBlocked } from "@/app/record/RecordScreen";
import { Failed, Waiting, useSubmit } from "@/app/record/submit";
import { saveOnDevice, saveRecording } from "@/lib/device/store";
import { MIN_SECONDS, formatShort, formatTimer, type Take } from "@/lib/recorder/take";
import { useRecorder } from "@/lib/recorder/useRecorder";
import {
  CLOSED_HOLD_MS,
  LEAVE_HOLD_MS,
  LIVE_UI_MS,
  OPENING_MS,
  STAND_MS,
  easeInOut,
  easeOut,
  lerp,
  useAfter,
  useProgress,
} from "@/lib/stage/motion";
import { CURTAIN_KEY } from "@/lib/stage/curtainHandoff";

// The weekly Performance (design v2, Perf-2 to Perf-6): closed curtains with the title card,
// curtains up on a lit stage, then the set: 3 to 5 minutes on a prompt, "Encore!", and scoring.
// Stage plays the closing (Perf-1) before it opens this, and the opening back after leaving.

export type Prompt = { id: string; text: string };

const TARGET_S = 180; // "In range at 3:00"
const NEAR_END_S = 270; // the recorder stops itself at 5:00

type Phase = "closed" | "opening" | "ready" | "live" | "bow" | "scoring" | "leaving" | "left";

/** Development preview only: hold one phase with sample recorder values. */
export type PerfPreview = { phase: Phase; elapsed?: number; durationS?: number; levels?: number[] };

export function PerformanceScreen({ name, week, prompts, preview }: { name: string; week: number; prompts: Prompt[]; preview?: PerfPreview }) {
  const router = useRouter();
  const realRec = useRecorder();
  const rec = preview ? previewRecorder(realRec, preview) : realRec;
  const [held, setPhase] = useState<Phase>(preview?.phase ?? "closed");
  const step = preview && held === preview.phase ? preview.phase : held;
  // The recorder decides when a set ends (stop, or the 5:00 hard stop): then it's the bow.
  const phase: Phase = step === "live" && rec.status === "stopped" && rec.take ? "bow" : step;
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
  }, [preview]);
  const prompt = prompts[promptAt % prompts.length];

  // The column's size, for curtain geometry in px.
  const box = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // A hidden or leaving page can report 0 by 0 for a frame: keep the last real size.
    const ro = new ResizeObserver(([e]) => {
      if (e.contentRect.width > 0 && e.contentRect.height > 0) setSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useAfter(phase === "closed" && !preview ? "closed" : null, CLOSED_HOLD_MS, () => setPhase("opening"));
  const opening = useProgress(phase === "opening" ? "opening" : null, OPENING_MS);
  const stand = useProgress(phase === "opening" && !preview ? "stand" : null, STAND_MS, () => setPhase((p) => (p === "opening" ? "ready" : p)));
  const leaving = useProgress(phase === "leaving" ? "leaving" : null, OPENING_MS);
  useAfter(phase === "leaving" && leaving >= 1 ? "left" : null, LEAVE_HOLD_MS, () => {
    try {
      sessionStorage.setItem(CURTAIN_KEY, "1");
    } catch {}
    setPhase("left");
    router.push("/");
  });

  function leave() {
    setConfirmLeave(false);
    // A take you walk away from is dropped, so the next visit starts clean.
    if (rec.status === "recording" || rec.status === "starting" || rec.take) rec.reset();
    setPhase("leaving");
  }


  // A blocked mic shows once the stage is lit, so the curtains still play.
  if (rec.status === "blocked" && (phase === "ready" || phase === "live")) return <MicBlocked />;

  // Curtain geometry: closed panels (half the width each) open into tied-back drapes.
  const half = size.w / 2;
  const drapeW = (96 / 390) * size.w;
  const open =
    phase === "opening" ? easeInOut(opening) : phase === "leaving" ? 1 - easeInOut(leaving) : phase === "closed" || phase === "left" ? 0 : 1;
  const rise = phase === "opening" ? easeOut(stand) : phase === "leaving" ? 1 - easeInOut(leaving) : open;
  const closedLook = open <= 0;
  const uiShown = phase === "ready" || phase === "live" || phase === "bow";

  if (phase === "scoring" && rec.take) return <Scoring take={rec.take} onAgain={() => { rec.reset(); setPhase("ready"); }} />;

  return (
    <main ref={box} className="relative h-dvh overflow-hidden" aria-label={`Week ${week} performance`}>
      <Backstage light={open} />
      {!closedLook && <StageFloor light={open} />}
      {!closedLook && <MicStand rise={rise} height={size.h - 164 - 300} />}
      {closedLook ? (
        <>
          <ClosedFloor />
          <ClosedCurtains />
          <Valance open={false} />
          {phase === "closed" && <TitleCard name={name} week={week} />}
        </>
      ) : (
        <>
          <Curtain width={lerp(half, drapeW, open)} height={lerp(size.h - 110, size.h - 174, open)} tie={open} />
          <Curtain width={lerp(half, drapeW, open)} height={lerp(size.h - 110, size.h - 174, open)} tie={open} flip />
          <Valance open />
          {phase === "opening" && opening < 0.4 && (
            <p
              aria-hidden="true"
              className="absolute inset-x-0 top-[110px] z-[5] text-center font-voice text-[26px] italic leading-[1.2]"
              style={{ opacity: 1 - opening / 0.4 }}
            >
              Curtains up…
            </p>
          )}
        </>
      )}

      {/* The live UI: close, timer, prompt or meter, record. Fades in once the stage is lit. */}
      <div
        className="absolute inset-0 z-[5] transition-opacity ease-out motion-reduce:transition-none"
        style={{ opacity: uiShown ? 1 : 0, visibility: uiShown ? "visible" : "hidden", transitionDuration: `${LIVE_UI_MS}ms` }}
      >
        <div className="absolute inset-x-3 top-[74px] flex items-center justify-between">
          <button
            type="button"
            onClick={() => (phase === "live" ? setConfirmLeave(true) : leave())}
            aria-label="Leave the stage"
            className="flex size-11 items-center justify-center rounded-full bg-white/85"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <Timer phase={phase} elapsed={rec.elapsed} take={rec.take} />
        </div>

        {phase === "ready" && prompt && (
          <PromptCard week={week} prompt={prompt} canShuffle={prompts.length > 1} onShuffle={() => setPromptAt((i) => i + 1)} />
        )}
        {phase === "live" && <LiveMeter levels={rec.levels} />}
        {phase === "bow" && rec.take && (
          <Bow
            take={rec.take}
            onScore={() => setPhase("scoring")}
            onAgain={() => {
              rec.reset();
              setPhase("ready");
            }}
          />
        )}

        {(phase === "ready" || phase === "live") && (
          <div className="absolute inset-x-0 bottom-9 flex flex-col items-center gap-2.5">
            <RecordButton
              size={80}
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
            <span className="rounded-full bg-white/85 px-2.5 py-1.5 text-xs font-medium leading-[1.3]" aria-live="polite">
              {rec.status === "unsupported"
                ? "This browser can't record audio. Open Mic Drop in Safari or Chrome."
                : rec.status === "error"
                  ? rec.error
                  : phase === "live"
                    ? rec.status === "starting"
                      ? "Allow the microphone to start."
                      : "Tap to finish your set"
                    : "Tap to go live. Stand up if you can."}
            </span>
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
    <div className="flex flex-col items-end gap-0.5 rounded-xl bg-white/85 px-3 py-2" role="timer" aria-label={`${formatShort(seconds)}, ${hint}`}>
      <span className="tabular font-display text-lg font-medium leading-none">{formatTimer(seconds)}</span>
      <span className="text-[10.5px] leading-none text-ink-2">{hint}</span>
    </div>
  );
}

function PromptCard({ week, prompt, canShuffle, onShuffle }: { week: number; prompt: Prompt; canShuffle: boolean; onShuffle: () => void }) {
  return (
    <div className="absolute inset-x-[104px] top-[136px] rounded-[14px] bg-white/90 px-3 py-3.5 text-center max-[379px]:inset-x-[88px]">
      <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">Week {week} · your set</p>
      <p className="pt-2 font-display text-[17px] font-medium leading-[1.25]" aria-live="polite">
        {prompt.text}
      </p>
      {canShuffle && (
        <button type="button" onClick={onShuffle} className="-mt-1.5 -mb-4 inline-flex min-h-11 items-center gap-[5px] text-xs font-medium leading-none underline-offset-2 hover:underline">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 4h4v4M20 4l-7 7M4 20l6.5-6.5M16 20h4v-4M20 20l-5-5M4 4l5 5" />
          </svg>
          New prompt
        </button>
      )}
    </div>
  );
}

// Perf-5: the LIVE chip and the last few seconds of level, 34 bars.
function LiveMeter({ levels }: { levels: number[] }) {
  const bars = levels.slice(-34);
  return (
    <>
      <div className="absolute top-[136px] left-5 flex items-center gap-2 rounded-full bg-white/90 px-2.5 py-[7px]">
        <span className="size-2 rounded-full bg-error" aria-hidden="true" />
        <span className="text-[11px] font-medium uppercase leading-none tracking-[0.08em]">Live</span>
      </div>
      <div
        role="img"
        aria-label="Live level meter"
        className="absolute inset-x-[104px] top-[186px] flex h-14 items-center gap-[3px] rounded-[14px] bg-white/90 px-3 max-[379px]:inset-x-[88px]"
      >
        {bars.map((v, i) => (
          <span key={i} className="flex-1 rounded-[2px] bg-ink" style={{ height: Math.max(4, Math.round(v * 50)) }} />
        ))}
      </div>
    </>
  );
}

// Perf-6: "Encore!", then score it or take it again. The take is saved on the phone here.
function Bow({ take, onScore, onAgain }: { take: Take; onScore: () => void; onAgain: () => void }) {
  const short = take.durationS < MIN_SECONDS;
  const time = formatShort(take.durationS);
  useEffect(() => {
    if (!short && saveOnDevice()) void saveRecording(take).catch(() => {});
  }, [take, short]);
  return (
    <>
      <div role="status" className="absolute inset-x-10 top-[150px] rounded-2xl bg-white/95 px-4 py-5 text-center">
        <p className="font-voice text-[34px] italic leading-[1.05]">{short ? "Short set!" : "Encore!"}</p>
        <p className="pt-2 text-sm leading-[1.45] text-ink-2">
          {short
            ? `${time} on stage. Scores need at least 30 seconds, so take it again.`
            : take.durationS < TARGET_S
              ? `${time} on stage. A little under 3 minutes, and it still counts.`
              : `${time} on stage. That’s this week’s performance in the bag.`}
        </p>
      </div>
      <div className="absolute inset-x-6 bottom-8 flex flex-col gap-2.5">
        {!short && <Button onClick={onScore}>Score my performance</Button>}
        <Button variant={short ? "primary" : "ghost"} onClick={onAgain}>
          Take it again
        </Button>
      </div>
    </>
  );
}

// Upload, analyse, open the Scorecard (the waiting screen from onboarding).
function Scoring({ take, onAgain }: { take: Take; onAgain: () => void }) {
  const submit = useSubmit(take, saveOnDevice(), "performance");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    submit.run();
  }, [submit]);
  if (submit.phase === "failed" && submit.failure) return <Failed failure={submit.failure} onRetry={submit.run} onRerecord={onAgain} />;
  if (submit.phase === "uploading" || submit.phase === "analysing" || submit.phase === "done" || submit.phase === "idle")
    return <Waiting phase={submit.phase === "idle" ? "uploading" : submit.phase} onCancel={submit.cancel} />;
  return (
    <main className="flex min-h-dvh flex-col justify-center gap-4 px-6">
      <p role="status" className="text-[15px] leading-normal">{submit.message}</p>
      <ButtonLink href="/">Back to Stage</ButtonLink>
    </main>
  );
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
