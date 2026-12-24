"use client";

import { useEffect, useRef, useState } from "react";
import { LevelMeter, MicBlocked } from "@/app/record/RecordScreen";
import { PaceBars } from "@/components/PaceBars";
import { Button } from "@/components/ui/Button";
import { RecordButton } from "@/components/ui/RecordButton";
import type { ExerciseRow } from "@/lib/exercise/model";
import { CARDS, MAX_STORY_S, MIN_CARD_S, type Speed, STORY, marksFor, readingPaces, slowerBy } from "@/lib/exercise/rush";
import { type Story, storyFor } from "@/lib/exercise/stories";
import { formatShort } from "@/lib/recorder/take";
import { useRecorder } from "@/lib/recorder/useRecorder";
import { TRIES_PER_DAY } from "@/lib/stage/model";
import { Check, Intro, Screen, type Today } from "./ExerciseScreen";

type Step = "intro" | "read" | "felt" | "tell";

const EYEBROW = "text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2";
const TITLE = "font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]";

/**
 * Rush and Land (#134). Round 1: read a story, a part at a time; the taps time it, nothing is
 * recorded. Round 2: a longer story in plain text on eight cards, told in your own style while
 * recording. When each card was tapped goes with the take, so the analysis knows which words
 * belong to which card.
 */
export function RushAndLand({ exercise, day, today }: { exercise: ExerciseRow; day: string; today: Today }) {
  const [step, setStep] = useState<Step>("intro");
  const [seconds, setSeconds] = useState<number[]>([]);
  const [used, setUsed] = useState(today.triesUsed);
  const [skip, setSkip] = useState(0);
  const rec = useRecorder({ maxSeconds: MAX_STORY_S });
  const [marks, setMarks] = useState<number[]>([]);
  const story = storyFor(day, skip);
  const recording = rec.status === "recording" || rec.status === "starting";
  useScreenOn(recording);

  if (step === "tell" && rec.status === "blocked") return <MicBlocked />;
  if (rec.status === "stopped" && rec.take)
    return (
      <Check
        key={rec.take.id}
        exercise={exercise}
        take={rec.take}
        marks={marksFor(marks, story.parts)}
        track={null}
        tryNumber={used + 1}
        today={today}
        onAgain={() => {
          setUsed((u) => u + 1);
          setMarks([]);
          rec.reset();
        }}
      />
    );

  if (step === "intro")
    return (
      <Screen exercise={exercise}>
        <Intro exercise={exercise} prompt={null} />
        <div className="flex-1" />
        <div className="flex flex-col gap-2.5 pt-6">
          <Button onClick={() => setStep("read")}>Start with the story</Button>
          {used > 0 && (
            <Button variant="ghost" onClick={() => setStep("tell")}>
              Skip to round 2
            </Button>
          )}
        </div>
      </Screen>
    );

  if (step === "read")
    return (
      <ReadStory
        exercise={exercise}
        onDone={(s) => {
          setSeconds(s);
          setStep("felt");
        }}
      />
    );

  if (step === "felt") {
    const rows = readingPaces(seconds);
    const slower = slowerBy(rows);
    return (
      <Screen exercise={exercise}>
        <section className="flex flex-col gap-2.5 pt-5">
          <p className={EYEBROW}>Round 1 · Read it</p>
          <h1 className={TITLE}>
            {slower == null ? "That was quick." : slower >= 20 ? `Your slow parts were ${slower}% slower.` : "Make the difference bigger."}
          </h1>
          <p className="text-[15px] leading-normal text-ink-2">
            {slower == null
              ? "Read each part aloud before you tap, and you’ll see your pace here."
              : slower >= 20
                ? "That’s the feeling. Now do it in your own style."
                : "Rush the details harder, and leave more room around the big moments."}
          </p>
        </section>
        {slower != null && (
          <div className="pt-6">
            <PaceBars rows={rows} />
          </div>
        )}
        <div className="flex-1" />
        <div className="flex flex-col gap-2.5 pt-6">
          <Button onClick={() => setStep("tell")}>Next, in your own style</Button>
          <Button variant="ghost" onClick={() => setStep("read")}>
            Read it again
          </Button>
        </div>
      </Screen>
    );
  }

  if (recording)
    return (
      <TellStory
        exercise={exercise}
        story={story}
        elapsed={rec.elapsed}
        levels={rec.levels}
        live={rec.status === "recording"}
        marks={marks}
        tryNumber={Math.min(used + 1, TRIES_PER_DAY)}
        onNext={() => {
          setMarks((m) => [...m, Math.round(rec.elapsed * 100) / 100]);
          window.scrollTo(0, 0); // on a small phone the last card may have been scrolled
        }}
        onFinish={rec.stop}
      />
    );

  return (
    <Screen exercise={exercise}>
      <section className="flex flex-col gap-2.5 pt-5">
        <p className={EYEBROW}>Round 2 · Your own style</p>
        <h1 className={TITLE}>{story.title}</h1>
        <p className="text-[15px] leading-normal text-ink-2">
          The story’s written for you, on eight cards. It takes 3 to 4 minutes. Each card says fast or slow, and how you do it is up to you. Change any words you like.
        </p>
        <Button variant="text" className="-ml-2.5 self-start" onClick={() => setSkip((n) => n + 1)}>
          Another story
        </Button>
      </section>
      <div className="flex-1" />
      <div className="flex flex-col items-center gap-3 pt-6">
        <RecordButton
          state={rec.status === "checking" || rec.status === "unsupported" ? "disabled" : "idle"}
          onClick={() => {
            setMarks([]);
            void rec.start(null);
          }}
        />
        <p className={`text-center text-[13px] leading-[1.3] ${rec.status === "error" || rec.status === "unsupported" ? "text-error" : "text-ink-2"}`} aria-live="polite">
          {rec.status === "unsupported"
            ? "This browser can't record audio. Open Mic Drop in Safari or Chrome."
            : rec.status === "error"
              ? rec.error
              : "Tap to start"}
        </p>
      </div>
    </Screen>
  );
}

function SpeedTag({ speed, feel }: { speed: Speed; feel: string }) {
  return (
    <span className={`self-start rounded-full border border-ink px-2.5 py-[7px] text-[13px] font-medium leading-none ${speed === "slow" ? "bg-ink text-on-ink" : ""}`}>
      {speed === "slow" ? "Slow" : "Fast"} · {feel}
    </span>
  );
}

function Dots({ at }: { at: number }) {
  return (
    <div className="flex gap-1.5" role="img" aria-label={`${at + 1} of ${CARDS.length}`}>
      {CARDS.map((_, i) => (
        <span key={i} className={`h-1 flex-1 rounded-full ${i <= at ? "bg-ink" : "bg-off"}`} />
      ))}
    </div>
  );
}

/** Round 1: the text looks like its speed. Fast is tight and slanted, slow is big with a line per sentence. */
function ReadStory({ exercise, onDone }: { exercise: ExerciseRow; onDone: (seconds: number[]) => void }) {
  const [at, setAt] = useState(0);
  const seconds = useRef<number[]>([]);
  const since = useRef(0);
  useEffect(() => {
    since.current = performance.now();
  }, [at]);
  const part = STORY[at];
  const last = at === STORY.length - 1;

  function next() {
    seconds.current[at] = (performance.now() - since.current) / 1000;
    if (last) onDone(seconds.current);
    else setAt(at + 1);
  }

  return (
    <Screen exercise={exercise}>
      <section className="flex flex-1 flex-col gap-5 pt-5">
        <p className={EYEBROW}>Round 1 · Read it aloud</p>
        <Dots at={at} />
        <SpeedTag speed={part.speed} feel={part.feel} />
        {part.speed === "fast" ? (
          <p className="font-voice text-[25px] italic leading-[1.25] tracking-[-0.02em]">{part.text}</p>
        ) : (
          <div className="flex flex-col gap-4">
            {part.text.split(/(?<=[.!?]”?)\s+/).map((line, i) => (
              <p key={i} className="font-display text-[27px] font-medium leading-[1.3] tracking-[0.02em] [word-spacing:0.12em]">
                {line}
              </p>
            ))}
          </div>
        )}
      </section>
      <div className="flex flex-col gap-3 pt-6">
        <Button onClick={next}>{last ? "Done" : "Next"}</Button>
        <p className="text-center text-[13px] leading-[1.3] text-ink-2">Tap as soon as you finish each part.</p>
      </div>
    </Screen>
  );
}

/** Round 2, live: this card's part of the story in plain text, its speed, and what comes next. */
function TellStory({
  exercise,
  story,
  elapsed,
  levels,
  live,
  marks,
  tryNumber,
  onNext,
  onFinish,
}: {
  exercise: ExerciseRow;
  story: Story;
  elapsed: number;
  levels: number[];
  live: boolean;
  marks: number[];
  tryNumber: number;
  onNext: () => void;
  onFinish: () => void;
}) {
  const at = marks.length;
  const card = CARDS[at];
  const next = CARDS[at + 1];
  const onCard = elapsed - (marks[at - 1] ?? 0);
  return (
    <Screen exercise={exercise}>
      <section className="flex flex-1 flex-col gap-4 pt-4 [@media(max-height:680px)]:gap-2.5 [@media(max-height:680px)]:pt-1">
        <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
          <p className={EYEBROW}>
            {exercise.title} · {tryNumber} of {TRIES_PER_DAY}
          </p>
          <span className={`tabular text-xs leading-none ${elapsed > MAX_STORY_S - 30 ? "text-warn" : "text-ink-2"}`} role="timer">
            {formatShort(elapsed)} · aim 3 to 4 min
          </span>
        </div>
        <Dots at={at} />
        <SpeedTag speed={card.speed} feel={card.feel} />
        {/* Smaller on a short screen, so the whole card shows above the bar: nobody can scroll while telling it. */}
        <p aria-live="polite" className="text-[clamp(17px,2.6dvh,21px)] leading-[1.4]">
          {story.parts[at]}
        </p>
        <div className="flex-1" />
      </section>
      <div className="sticky bottom-0 -mx-5 -mb-8 flex flex-col gap-2.5 bg-paper px-5 pt-2.5 pb-5">
        <LevelMeter levels={levels} live={live} height={20} />
        <Button onClick={next ? onNext : onFinish} disabled={!live || onCard < MIN_CARD_S}>
          {next ? "Next card" : "Finish"}
        </Button>
        <p className="text-center text-[13px] leading-[1.3] text-ink-2">
          {!live ? "Allow the microphone to start." : next ? `Next, ${next.speed}: ${next.name.toLowerCase()}` : "Last card. Land it."}
        </p>
      </div>
    </Screen>
  );
}

/** Keep the phone awake while recording: four minutes is long enough for the screen to lock. */
function useScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    navigator.wakeLock.request("screen").then(
      (l) => {
        if (over) void l.release();
        else lock = l;
      },
      () => {}, // low battery, or not allowed: the recording still works
    );
    return () => {
      over = true;
      void lock?.release();
    };
  }, [on]);
}
