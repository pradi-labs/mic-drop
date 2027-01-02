"use client";

import { useState } from "react";
import { MicBlocked } from "@/app/record/RecordScreen";
import { RecordButton } from "@/components/ui/RecordButton";
import type { ExerciseRow } from "@/lib/exercise/model";
import { useSay } from "@/lib/exercise/useSay";
import { formatShort } from "@/lib/recorder/take";
import { useRecorder } from "@/lib/recorder/useRecorder";
import { useScreenOn } from "@/lib/recorder/useScreenOn";
import { TRIES_PER_DAY } from "@/lib/stage/model";
import { Check, type Today } from "./ExerciseScreen";
import { Board, GameScreen } from "./GameBoard";

const MIN_TAKE_S = 3; // a tap to stop sooner than this is a double tap
const MAX_TAKE_S = 120; // the longest twister three times, at a slow pace, takes about 80 s

/** The tongue twister (#165): one screen. Read it, or hear it first, then tap, say it 3 times, tap again. */
export function Twister({ exercise, text, today }: { exercise: ExerciseRow; text: string; today: Today }) {
  const rec = useRecorder({ maxSeconds: MAX_TAKE_S });
  const [used, setUsed] = useState(today.triesUsed);
  useScreenOn(rec.status === "recording");

  if (rec.status === "blocked") return <MicBlocked />;
  if (rec.status === "stopped" && rec.take)
    return (
      <Check
        key={rec.take.id}
        exercise={exercise}
        take={rec.take}
        track={null}
        tryNumber={used + 1}
        today={today}
        onAgain={() => {
          setUsed((u) => u + 1);
          rec.reset();
        }}
      />
    );
  return (
    <TwisterScreen
      exercise={exercise}
      text={text}
      status={rec.status === "stopped" ? "ready" : rec.status}
      error={rec.error}
      elapsed={rec.elapsed}
      tryNumber={Math.min(used + 1, TRIES_PER_DAY)}
      onTap={() => {
        if (rec.status !== "recording") void rec.start(null);
        else if (rec.elapsed >= MIN_TAKE_S) rec.stop();
      }}
    />
  );
}

type Status = "checking" | "ready" | "starting" | "recording" | "unsupported" | "error";

/** The same screen before and while it records, so the words never move. */
export function TwisterScreen({ exercise, text, status, error = "", elapsed, tryNumber, onTap }: { exercise: ExerciseRow; text: string; status: Status; error?: string; elapsed: number; tryNumber: number; onTap: () => void }) {
  const recording = status === "recording";
  const { supported, saying, say, stop } = useSay(text);
  const hearing = saying.state === "waiting" || saying.state === "speaking";
  const idle = status === "ready" || status === "error";
  const wrong = status === "error" || status === "unsupported";
  // Smaller on short phones, so the button stays on the screen with every twister.
  const size =
    text.length > 150
      ? "text-[22px] [@media(max-height:680px)]:text-[18px]"
      : text.length > 90
        ? "text-[27px] [@media(max-height:680px)]:text-[22px]"
        : "text-[34px] [@media(max-height:680px)]:text-[26px]";
  return (
    <GameScreen exercise={exercise} title="Say it 3 times">
      <Board className="mt-4 flex max-h-[420px] min-h-[240px] flex-1 flex-col p-5">
        <div className="tabular flex justify-between gap-2 text-[13px] leading-none text-cream/80">
          <span>Twister of the day</span>
          {recording ? <span role="timer">{formatShort(elapsed)}</span> : <span>Try {tryNumber} of {TRIES_PER_DAY}</span>}
        </div>
        <div className="flex flex-1 items-center py-4 [@media(max-height:680px)]:py-2">
          <p className={`font-voice italic leading-[1.25] text-cream ${size}`}>
            {saying.state === "speaking" && saying.to > 0 ? (
              <>
                {text.slice(0, saying.from)}
                <span className="text-spotlight">{text.slice(saying.from, saying.to)}</span>
                {text.slice(saying.to)}
              </>
            ) : (
              text
            )}
          </p>
        </div>
        {/* Keeps its place while recording, so the words don't move. */}
        {supported && (
          <div className={`-mb-2 flex items-center gap-3 ${recording || status === "starting" ? "invisible" : ""}`}>
            <button type="button" onClick={hearing ? stop : say} className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-cream/40 px-4 text-[15px] font-medium text-cream">
              {hearing ? <StopIcon /> : <SpeakerIcon />}
              {hearing ? "Stop" : "Hear it"}
            </button>
            <span className="text-[13px] leading-[1.3] text-cream/80" role="status">
              {saying.state === "failed" && "Couldn’t play it. Try again."}
            </span>
          </div>
        )}
      </Board>
      <div className="flex flex-col items-center gap-3.5 pt-6 [@media(max-height:680px)]:pt-4">
        <RecordButton
          state={recording ? "recording" : idle ? "idle" : "disabled"}
          onClick={() => {
            stop(); // never into the mic
            onTap();
          }}
        />
        <p className={`min-h-[2.6em] max-w-[300px] text-center text-[15px] leading-[1.3] ${wrong ? "text-error" : ""}`} aria-live="polite">
          {status === "unsupported"
            ? "This browser can't record audio. Open Mic Drop in Safari or Chrome."
            : status === "error"
              ? error
              : status === "starting"
                ? "Allow the microphone to start"
                : recording
                  ? "Listening. Tap when you’ve said it 3 times"
                  : "Tap, then say it 3 times in a row, clearly and quickly"}
        </p>
      </div>
    </GameScreen>
  );
}

function SpeakerIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="2" />
    </svg>
  );
}
