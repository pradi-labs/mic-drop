"use client";

import { LevelMeter } from "@/components/ui/LevelMeter";
import { OnboardingProgress } from "@/components/OnboardingProgress";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MicIcon } from "@/components/MicIcon";
import {
  MIN_SECONDS,
  TARGET_MAX_SECONDS,
  TARGET_MIN_SECONDS,
  formatShort,
  formatTimer,
  type Take,
} from "@/lib/recorder/take";
import { takeFromVideo, VideoError } from "@/lib/recorder/fromVideo";
import { useRecorder } from "@/lib/recorder/useRecorder";
import {
  saveOnDevice,
  deleteRecording,
  getRecording,
  saveRecording,
  type SavedRecording,
} from "@/lib/device/store";
import { AudioPlayer } from "./AudioPlayer";
import { Failed, SubmitMessage, Waiting, useSubmit } from "./submit";

export type Prompt = { id: string; text: string };

const button =
  "flex h-[52px] w-full items-center justify-center gap-2 rounded-full border px-[22px] text-[15px] font-medium disabled:opacity-50";
const primary = `${button} border-ink bg-ink text-white`;
const ghost = `${button} border-line-strong bg-card text-ink`;

// `baseline`: the last onboarding step (Onb-5). The take is sent as the baseline, which picks
// the first focus week.
// `talk`: from the rehearsal plan (#136), which has its own words instead of a prompt.
export function RecordScreen({ prompts, talk = null, baseline = false }: { prompts: Prompt[]; talk?: { label: string; text: string } | null; baseline?: boolean }) {
  const rec = useRecorder();
  const [promptIndex, setPromptIndex] = useState(0);
  const [confirmShort, setConfirmShort] = useState(false);
  const [video, setVideo] = useState<Take | null>(null); // the sound of an uploaded video (#93)
  const prompt = talk ? { id: "", text: talk.text } : prompts[promptIndex % prompts.length];
  const back = talk ? "/green-room/prep" : "/";

  const recording = rec.status === "recording";
  const stopped = rec.status === "stopped" && rec.take;

  function onRecordButton() {
    if (recording) {
      if (rec.elapsed < MIN_SECONDS) setConfirmShort(true);
      else rec.stop();
    } else {
      rec.start(prompt.id || null);
    }
  }

  if (video) {
    return (
      <Stopped
        key={video.id}
        take={video}
        baseline={baseline}
        talk={!!talk}
        fromVideo
        onRerecord={() => {
          void deleteRecording(video.id);
          setVideo(null);
        }}
      />
    );
  }

  if (rec.status === "blocked") return <MicBlocked onVideo={setVideo} />;

  if (stopped && rec.take) {
    return (
      <Stopped
        key={rec.take.id}
        take={rec.take}
        baseline={baseline}
        talk={!!talk}
        onRerecord={() => {
          // A take you re-record over was never scored: don't keep it on the device.
          void deleteRecording(rec.take!.id);
          rec.reset();
        }}
      />
    );
  }

  return (
    <main className="relative flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      {baseline && (
        <div className="pb-2">
          <OnboardingProgress step={5} />
        </div>
      )}
      <header className="-mx-2.5 flex items-center justify-between gap-2">
        <BackLink href={back} />
        <Timer elapsed={rec.elapsed} active={recording || rec.status === "starting"} talk={!!talk} aim={talk ? "Up to 5 min" : baseline ? "Aim for about 2 min" : undefined} />
      </header>

      {recording && (
        <p className="flex items-center gap-2 pt-1 text-xs font-medium uppercase tracking-[0.06em]">
          <span className="size-2 rounded-full bg-error" aria-hidden="true" />
          Recording
        </p>
      )}

      <section className="flex flex-col gap-3 pt-5">
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
          {talk ? talk.label : baseline ? "Your first take · just talk, no prep" : "Your prompt"}
        </p>
        <p className="font-display text-[26px] font-medium leading-[1.25]" aria-live="polite">
          {prompt.text}
        </p>
        {!recording && rec.status !== "starting" && !talk && prompts.length > 1 && (
          <button
            type="button"
            onClick={() => setPromptIndex((i) => i + 1)}
            className="-my-3 inline-flex h-11 items-center gap-1.5 self-start text-[13px] font-medium underline underline-offset-[3px]"
          >
            <ShuffleIcon />
            New prompt
          </button>
        )}
      </section>

      <div className="flex-1" />
      <LevelMeter levels={rec.levels} live={recording} />
      <div className="flex-1" />

      <div className="flex justify-center">
        <button
          type="button"
          onClick={onRecordButton}
          disabled={
            rec.status === "starting" || rec.status === "checking" || rec.status === "unsupported"
          }
          aria-label={recording ? "Stop recording" : "Start recording"}
          className={`flex size-[88px] items-center justify-center rounded-full bg-spotlight disabled:opacity-50 ${
            recording ? "motion-safe:animate-[record-pulse_1.6s_ease-out_infinite] shadow-[0_0_0_10px_rgba(255,200,61,0.28)]" : ""
          }`}
        >
          {recording ? (
            <span className="size-[26px] rounded-md bg-ink" aria-hidden="true" />
          ) : (
            <MicIcon size={30} />
          )}
        </button>
      </div>
      <p
        className={`pt-3.5 text-center text-[13px] leading-[1.3] ${
          rec.status === "error" || rec.status === "unsupported" ? "text-error" : "text-ink-2"
        }`}
        role={rec.status === "error" ? "alert" : undefined}
        aria-live="polite"
      >
        {tipLine(rec.status, rec.hint, rec.error)}
      </p>
      {!recording && rec.status !== "starting" && <UploadVideo onTake={setVideo} />}

      {/* Only while recording, so it closes itself if the take ends some other way. */}
      {confirmShort && recording && (
        <TooShortSheet
          elapsed={rec.elapsed}
          onKeepGoing={() => setConfirmShort(false)}
          onStopAnyway={() => {
            setConfirmShort(false);
            rec.stop();
          }}
        />
      )}
    </main>
  );
}

// "Upload a video instead" (#93): the video's sound becomes the take, and only that sound is
// sent. The take then goes the same way as a recorded one: saved here, played back, Analyse.
// `onStage`: on the Performance's dark stage (#93), light text instead of ink.
export function UploadVideo({ onTake, onStage = false }: { onTake: (take: Take) => void; onStage?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  // Reading a long video takes a while. If you go live or leave meanwhile, this is gone from the
  // screen, and the video you moved on from must not become the take (#105 review).
  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
    return () => void (shown.current = false);
  }, []);

  async function onPick(file: File | undefined) {
    if (!file) return;
    setError("");
    setReading(true);
    try {
      const take = await takeFromVideo(file);
      if (shown.current) onTake(take);
    } catch (e) {
      if (shown.current) setError(e instanceof VideoError ? e.message : "Couldn't read that video. Try another one.");
    } finally {
      setReading(false); // even off screen: Next keeps this state, so the button would stay stuck
      if (input.current) input.current.value = ""; // picking the same file again still fires
    }
  }

  return (
    <div className="flex flex-col items-center pt-1">
      <input
        ref={input}
        type="file"
        accept="video/*,audio/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void onPick(e.target.files?.[0])}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={reading}
        className="inline-flex h-11 items-center text-[13px] font-medium underline underline-offset-[3px] disabled:no-underline disabled:opacity-60"
      >
        {reading ? "Reading the video\u2019s sound\u2026" : "Or upload a video"}
      </button>
      {error ? (
        <p role="alert" className={`max-w-[320px] text-center text-[13px] leading-[1.3] ${onStage ? "text-[#FFC2B8]" : "text-error"}`}>
          {error}
        </p>
      ) : (
        <p className={`text-center text-xs leading-[1.3] ${onStage ? "text-[#FFF7EE]/70" : "text-ink-2"}`}>Up to 5 minutes. Only its sound is sent.</p>
      )}
    </div>
  );
}

function tipLine(status: string, hint: string, error: string): string {
  if (status === "unsupported")
    return "This browser can't record audio. Open Mic Drop in Safari or Chrome.";
  if (status === "error") return error;
  if (status === "starting") return "Allow the microphone to start.";
  if (status === "recording") {
    if (hint === "loud") return "Too loud. Move the phone back a little.";
    if (hint === "quiet") return "Can't hear you. Move a little closer.";
    return "Tap to stop when you're done.";
  }
  return "Quiet room, phone about 20 cm away.";
}

export function BackLink({ href = "/" }: { href?: string }) {
  return (
    <div className="min-w-11">
      <Link href={href} aria-label="Back" className="flex size-11 items-center justify-center rounded-full">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </Link>
    </div>
  );
}

// `talk`: a rehearsal runs up to the 5 minute stop, so there's no 60 to 120 s to aim for.
function Timer({ elapsed, active, talk, aim = "Aim for 60 to 120 s" }: { elapsed: number; active: boolean; talk: boolean; aim?: string }) {
  let label = aim;
  let tone = "text-ink-2";
  if (talk) {
    if (active && elapsed >= 1 && elapsed < MIN_SECONDS) label = "Under the minimum";
  } else if (active && elapsed >= TARGET_MAX_SECONDS) {
    label = "Wrap it up";
    tone = "text-warn";
  } else if (active && elapsed >= TARGET_MIN_SECONDS) {
    label = "In range · 60 to 120 s";
    tone = "text-ink";
  } else if (active && elapsed >= 1) {
    label = elapsed < MIN_SECONDS ? "Under the minimum" : aim;
  }
  return (
    <div className="flex min-w-11 flex-col items-end gap-0.5 pr-2.5">
      <span
        className={`tabular font-display text-xl font-medium leading-none ${tone}`}
        role="timer"
        aria-label={`${Math.floor(elapsed)} seconds`}
      >
        {formatTimer(elapsed)}
      </span>
      <span className={`text-[11px] leading-none ${label === "Wrap it up" ? "text-warn" : "text-ink-2"}`}>
        {label}
      </span>
    </div>
  );
}


function TooShortSheet({
  elapsed,
  onKeepGoing,
  onStopAnyway,
}: {
  elapsed: number;
  onKeepGoing: () => void;
  onStopAnyway: () => void;
}) {
  const keepRef = useRef<HTMLButtonElement>(null);
  useEffect(() => keepRef.current?.focus(), []);
  return (
    <>
      <div className="fixed inset-0 bg-ink/30" aria-hidden="true" onClick={onKeepGoing} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="too-short-title"
        onKeyDown={(e) => e.key === "Escape" && onKeepGoing()}
        className="fixed inset-x-0 bottom-0 mx-auto flex w-full max-w-[480px] flex-col gap-3 rounded-t-3xl bg-card px-6 pt-6 pb-10"
      >
        <h2 id="too-short-title" className="font-display text-[22px] font-medium leading-[1.2]">
          Too short to score. Keep going?
        </h2>
        <p className="text-[15px] leading-normal text-ink-2">
          That was {formatShort(elapsed)}. Scores need at least {MIN_SECONDS} seconds of talking.
        </p>
        <div className="flex flex-col gap-2.5 pt-2">
          <button ref={keepRef} type="button" onClick={onKeepGoing} className={primary}>
            Keep going
          </button>
          <button type="button" onClick={onStopAnyway} className={ghost}>
            Stop anyway
          </button>
        </div>
      </div>
    </>
  );
}

function Stopped({
  take,
  baseline,
  talk,
  fromVideo = false,
  onRerecord,
}: {
  take: Take;
  baseline: boolean;
  talk: boolean; // a rehearsal (#136): back to its plan, and any length up to the stop is fine
  fromVideo?: boolean; // the sound of an uploaded video (#93)
  onRerecord: () => void;
}) {
  const d = take.durationS;
  const back = talk ? "/green-room/prep" : "/";
  const tooShort = d < MIN_SECONDS;
  const rangeLabel = tooShort
    ? "too short"
    : talk
      ? ""
      : d < TARGET_MIN_SECONDS
        ? "under 60 s"
        : d > TARGET_MAX_SECONDS
          ? "over 2 min"
          : "in range";
  const saved = useSavedOnDevice(take, baseline ? "baseline" : "daily");
  const submit = useSubmit(take, saved.state === "saved", baseline ? "baseline" : undefined);

  if (submit.phase === "uploading" || submit.phase === "analysing" || submit.phase === "done") {
    return <Waiting phase={submit.phase} onCancel={submit.cancel} />;
  }
  if (submit.phase === "failed" && submit.failure) {
    return (
      <Failed
        failure={submit.failure}
        onRetry={submit.run}
        onRerecord={onRerecord}
        top={
          <header className="-mx-2.5 flex items-center justify-between gap-2">
            <BackLink href={back} />
          </header>
        }
      />
    );
  }
  const line = tooShort
    ? "Too short to score. Have another go?"
    : d < TARGET_MIN_SECONDS
      ? "Short and sweet. Want it scored?"
      : "Mic drop. Want it scored?";

  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      <header className="-mx-2.5 flex items-center justify-between gap-2">
        <BackLink href={back} />
      </header>
      <section className="flex flex-col gap-3 pt-6">
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
          {fromVideo ? "From your video" : "Take stopped"}
        </p>
        <p className="flex items-baseline gap-2">
          <span className="tabular font-display text-[56px] font-medium leading-none tracking-[-0.02em]">
            {formatShort(d)}
          </span>
          <span className="text-sm leading-none text-ink-2">{rangeLabel}</span>
        </p>
        <p className="font-voice text-xl italic leading-[1.25]">{line}</p>
      </section>
      <div className="pt-6">
        <AudioPlayer take={saved.recording ?? take} />
        <SaveStatus state={saved.state} />
      </div>
      <div className="flex-1" />
      <SubmitMessage submit={submit} />
      <div className="flex flex-col gap-2.5">
        {submit.phase === "off" ? (
          <Link href="/" className={primary}>
            Done
          </Link>
        ) : (
          <button
            type="button"
            onClick={submit.run}
            disabled={tooShort || saved.state === "saving"}
            className={primary}
          >
            {submit.phase === "cancelled" ? "Try again" : "Analyse"}
          </button>
        )}
        <button type="button" onClick={onRerecord} className={ghost}>
          {fromVideo ? "Pick another" : "Re-record"}
        </button>
      </div>
    </main>
  );
}

type SaveState = "saving" | "saved" | "failed" | "off";

/**
 * Save the take on this device as soon as it stops, then play it back from there, so what you
 * hear is what's kept (#4). If saving fails, playback falls back to the take in memory.
 */
function useSavedOnDevice(take: Take, kind: "baseline" | "daily"): { state: SaveState; recording: SavedRecording | null } {
  const [result, setResult] = useState<{ state: SaveState; recording: SavedRecording | null }>({
    state: saveOnDevice() ? "saving" : "off",
    recording: null,
  });
  useEffect(() => {
    if (!saveOnDevice()) return;
    let cancelled = false;
    saveRecording(take, kind)
      .then(() => getRecording(take.id))
      .then((found) => {
        if (cancelled) return;
        setResult(
          found.status === "here"
            ? { state: "saved", recording: found.recording }
            : { state: "failed", recording: null },
        );
      })
      .catch(() => !cancelled && setResult({ state: "failed", recording: null }));
    return () => {
      cancelled = true;
    };
  }, [take, kind]);
  return result;
}

function SaveStatus({ state }: { state: SaveState }) {
  if (state === "saved")
    return <p className="pt-2 text-xs text-ink-2">Saved on this device. Only you can play it.</p>;
  if (state === "failed")
    return (
      <p role="alert" className="pt-2 text-xs text-error">
        Couldn&rsquo;t save on this device. Use &ldquo;Save a copy&rdquo; to keep it.
      </p>
    );
  return null;
}

// `onVideo`: on the Record screen a video's sound can still be the take (#93), mic or not.
export function MicBlocked({ onVideo }: { onVideo?: (take: Take) => void } = {}) {
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <header className="-mx-2.5 flex items-center">
        <BackLink />
      </header>
      <div className="flex-1" />
      <section className="flex flex-col gap-3.5">
        <div className="flex size-14 items-center justify-center rounded-full bg-error-tint text-error">
          <MicIcon size={24} />
        </div>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">
          Mic&rsquo;s switched off
        </h1>
        <p className="text-[15px] leading-normal text-ink-2">
          Your browser is blocking the microphone, so recording can&rsquo;t start. Allow it, then
          come back.
        </p>
        <div className="flex flex-col gap-2 rounded-[14px] border border-line bg-card px-4 py-3.5 text-sm font-medium leading-[1.4]">
          <p>iPhone: Settings › Safari › Microphone › Allow</p>
          <p>Chrome: lock icon › Microphone › Allow, then reload</p>
        </div>
      </section>
      <div className="flex-1" />
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          disabled
          aria-label="Start recording (microphone blocked)"
          className="flex size-[88px] items-center justify-center rounded-full bg-muted text-[#A9A4AE]"
        >
          <MicIcon size={30} />
        </button>
        <span className="text-[13px] leading-none text-ink-2">
          Recording is off until the mic is allowed
        </span>
        {onVideo && <UploadVideo onTake={onVideo} />}
      </div>
    </main>
  );
}

function ShuffleIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 4h4v4M20 4l-7 7M4 20l6.5-6.5M16 20h4v-4M20 20l-5-5M4 4l5 5" />
    </svg>
  );
}

// Exercise and Emotion range screens import it from here.
export { LevelMeter };
