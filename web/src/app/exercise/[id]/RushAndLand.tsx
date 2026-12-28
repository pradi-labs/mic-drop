"use client";

import { useEffect, useRef, useState } from "react";
import { LevelMeter, MicBlocked } from "@/app/record/RecordScreen";
import { PaceBars } from "@/components/PaceBars";
import { Button } from "@/components/ui/Button";
import { RecordButton } from "@/components/ui/RecordButton";
import type { ExerciseRow } from "@/lib/exercise/model";
import { CARDS, DAYS_WITH_WORDS, MAX_STORY_S, MIN_CARD_S, MIN_OWN_S, type Speed, STORY, marksFor, readingPaces, slowerBy } from "@/lib/exercise/rush";
import { type Story, storyFor, topicFor } from "@/lib/exercise/stories";
import { formatShort } from "@/lib/recorder/take";
import { useRecorder } from "@/lib/recorder/useRecorder";
import { TRIES_PER_DAY } from "@/lib/stage/model";
import { Check, Intro, Screen, type Today } from "./ExerciseScreen";

type Step = "intro" | "read" | "felt" | "tell";

const EYEBROW = "text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2";
const TITLE = "font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]";

// The example is only for the first time, so these replace the exercise's own steps there.
const FIRST_STEPS = [
  "Read a short example aloud. The look of each line tells you the speed.",
  "Then record a longer story on eight cards. The words are there for you.",
  "Go fast through the details and the energy. Slow down for the big moments.",
];

/**
 * Rush and Land (#134, #143). For the first few days of practice: a written story on eight cards
 * while recording, fast or slow. When each card was tapped goes with the take, so the analysis
 * knows which words belong to which card. After that, a story of your own with only a topic: the
 * analysis finds its big moments and checks that you slowed down for them. The first time ever
 * starts with an example to read: the taps time it, nothing is recorded.
 *
 * `daysDone`: days before today with a checked take of this exercise.
 */
export function RushAndLand({ exercise, day, today, daysDone }: { exercise: ExerciseRow; day: string; today: Today; daysDone: number }) {
  const [step, setStep] = useState<Step>(daysDone > 0 || today.triesUsed > 0 ? "tell" : "intro");
  const unlocked = daysDone >= DAYS_WITH_WORDS;
  const [own, setOwn] = useState(unlocked);
  const [seconds, setSeconds] = useState<number[]>([]);
  const [used, setUsed] = useState(today.triesUsed);
  const [skip, setSkip] = useState(0);
  const rec = useRecorder({ maxSeconds: MAX_STORY_S });
  const [marks, setMarks] = useState<number[]>([]);
  const story = storyFor(day, skip);
  const recording = rec.status === "recording" || rec.status === "starting";
  useScreenOn(recording);

  if (step === "tell" && rec.status === "blocked") return <MicBlocked />;
  // Too short to check: say so before it's sent, so it doesn't use a try.
  if (own && rec.status === "stopped" && rec.take && rec.take.durationS < MIN_OWN_S)
    return (
      <Screen exercise={exercise}>
        <section className="flex flex-col gap-2.5 pt-5" role="status">
          <p className={EYEBROW}>{exercise.title} · Your own story</p>
          <h1 className={TITLE}>That was only {formatShort(rec.take.durationS)}.</h1>
          <p className="text-[15px] leading-normal text-ink-2">
            Keep going for 2 to 3 minutes, so there are enough big moments to check. This one didn’t use a try.
          </p>
        </section>
        <div className="flex-1" />
        <Button onClick={rec.reset}>Start again</Button>
      </Screen>
    );
  if (rec.status === "stopped" && rec.take)
    return (
      <Check
        key={rec.take.id}
        exercise={exercise}
        take={rec.take}
        marks={own ? { own: true } : marksFor(marks, story.parts)}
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
        <Intro exercise={{ ...exercise, steps: FIRST_STEPS }} prompt={null} />
        <div className="flex-1" />
        <div className="flex flex-col gap-2.5 pt-6">
          <Button onClick={() => setStep("read")}>Start with the example</Button>
          <Button variant="ghost" onClick={() => setStep("tell")}>
            Skip the example
          </Button>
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
          <p className={EYEBROW}>The example</p>
          <h1 className={TITLE}>
            {slower == null ? "That was quick." : slower >= 20 ? `Your slow parts were ${slower}% slower.` : "Make the difference bigger."}
          </h1>
          <p className="text-[15px] leading-normal text-ink-2">
            {slower == null
              ? "Read each part aloud before you tap, and you’ll see your pace here."
              : slower >= 20
                ? "That’s the feeling. Now do it with a longer story."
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
          <Button onClick={() => setStep("tell")}>Next, your story</Button>
          <Button variant="ghost" onClick={() => setStep("read")}>
            Read it again
          </Button>
        </div>
      </Screen>
    );
  }

  if (recording && own)
    return (
      <OwnStory
        exercise={exercise}
        topic={topicFor(day, skip)}
        elapsed={rec.elapsed}
        levels={rec.levels}
        live={rec.status === "recording"}
        tryNumber={Math.min(used + 1, TRIES_PER_DAY)}
        onStop={() => rec.elapsed >= MIN_CARD_S && rec.stop()}
      />
    );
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
        <p className={EYEBROW}>
          {exercise.title} · {own ? "Your own story" : "With the words"}
        </p>
        <h1 className={TITLE}>{own ? topicFor(day, skip) : story.title}</h1>
        <p className="text-[15px] leading-normal text-ink-2">
          {own
            ? "Tell a true story, or make one up, for 2 to 3 minutes. There are no words this time. Rush the details, and slow down for the big moments. We’ll show you where you did."
            : "The story’s written for you, on eight cards. It takes 3 to 4 minutes. Each card says fast or slow, and how you do it is up to you. Change any words you like."}
        </p>
        <Button variant="text" className="-ml-2.5 self-start" onClick={() => setSkip((n) => n + 1)}>
          {own ? "Another topic" : "Another story"}
        </Button>
        <p className="pt-2 text-sm font-medium leading-[1.35]">{own ? "Goal: 2 of your 5 big moments 20% slower than the rest" : exercise.goal.replace(/\.$/, "")}</p>
        {!unlocked && (
          <p className="text-[13px] leading-[1.4] text-ink-2">
            Day {daysDone + 1} of {DAYS_WITH_WORDS} with the words. After that, you tell your own story.
          </p>
        )}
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
        {unlocked && (
          <Button variant="text" onClick={() => setOwn((o) => !o)}>
            {own ? "Use a written story today" : "Tell my own story"}
          </Button>
        )}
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

/** The example: the text looks like its speed. Fast is tight and slanted, slow is big with a line per sentence. */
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
        <p className={EYEBROW}>The example · Read it aloud</p>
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

/** Live, with the words: this card's part of the story in plain text, its speed, and what comes next. */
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

/** Live, your own story: the topic and one reminder. Nothing to read, nothing to tap but stop. */
function OwnStory({
  exercise,
  topic,
  elapsed,
  levels,
  live,
  tryNumber,
  onStop,
}: {
  exercise: ExerciseRow;
  topic: string;
  elapsed: number;
  levels: number[];
  live: boolean;
  tryNumber: number;
  onStop: () => void;
}) {
  return (
    <Screen exercise={exercise}>
      <section className="flex flex-1 flex-col gap-2.5 pt-5">
        <p className={EYEBROW}>
          {exercise.title} · {tryNumber} of {TRIES_PER_DAY}
        </p>
        <h1 className={TITLE}>{topic}</h1>
        <p className="text-[15px] leading-normal text-ink-2">Rush the details. Slow down for the big moments.</p>
        <div className="flex-1" />
        <div className={`tabular flex justify-end pb-2 text-xs leading-none ${elapsed > MAX_STORY_S - 30 ? "text-warn" : "text-ink-2"}`} role="timer">
          {formatShort(elapsed)} · aim 2 to 3 min
        </div>
        <LevelMeter levels={levels} live={live} />
      </section>
      <div className="flex flex-col items-center gap-3 pt-6">
        <RecordButton state={live ? "recording" : "disabled"} onClick={onStop} />
        <p className="text-center text-[13px] leading-[1.3] text-ink-2" aria-live="polite">
          {live ? "Tap when your story ends" : "Allow the microphone to start."}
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
