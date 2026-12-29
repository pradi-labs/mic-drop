"use client";

import { useState } from "react";
import { MicBlocked } from "@/app/record/RecordScreen";
import { Button } from "@/components/ui/Button";
import { RecordButton } from "@/components/ui/RecordButton";
import type { ExerciseRow } from "@/lib/exercise/model";
import { MIN_CARDS, type Slide, type SlideCard, cardAt, cardsFor } from "@/lib/exercise/slides";
import { formatShort } from "@/lib/recorder/take";
import { useRecorder } from "@/lib/recorder/useRecorder";
import { useScreenOn } from "@/lib/recorder/useScreenOn";
import { TRIES_PER_DAY } from "@/lib/stage/model";
import { Check, Intro, Screen, type Today } from "./ExerciseScreen";
import { Board, GameScreen } from "./GameBoard";

const WAY: Record<Slide, { name: string; how: string; next: string }> = {
  up: { name: "Go up", how: "Start low, end high", next: "Next: go up" },
  down: { name: "Come down", how: "Start high, end low", next: "Next: come down" },
};

/**
 * Siren (#158): slide your voice up through one sentence, then down through the next. The cards
 * move on by themselves for about two and a half minutes, and the recording ends with the last one.
 * The check is your range over the whole take, in semitones. Your pitch line shows on the result only.
 */
export function Siren({ exercise, day, today }: { exercise: ExerciseRow; day: string; today: Today }) {
  const cards = cardsFor(day);
  const rec = useRecorder({ pitch: true, maxSeconds: cards[cards.length - 1].end });
  const [used, setUsed] = useState(today.triesUsed);
  const recording = rec.status === "recording" || rec.status === "starting";
  useScreenOn(recording);

  if (rec.status === "blocked") return <MicBlocked />;
  if (rec.status === "stopped" && rec.take) {
    // Too short to check: say so before it's sent, so it doesn't use a try.
    if (rec.take.durationS < cards[MIN_CARDS - 1].end)
      return (
        <Screen exercise={exercise}>
          <section className="flex flex-col gap-2.5 pt-5" role="status">
            <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">That was only {formatShort(rec.take.durationS)}.</h1>
            <p className="text-[15px] leading-normal text-ink-2">Say at least {MIN_CARDS} sentences, so there’s enough to check. This one didn’t use a try.</p>
          </section>
          <div className="flex-1" />
          <Button onClick={rec.reset}>Start again</Button>
        </Screen>
      );
    return (
      <Check
        key={rec.take.id}
        exercise={exercise}
        take={rec.take}
        track={rec.pitches}
        tryNumber={used + 1}
        today={today}
        onAgain={() => {
          setUsed((u) => u + 1);
          rec.reset();
        }}
      />
    );
  }
  if (recording)
    return <SirenCards exercise={exercise} cards={cards} elapsed={rec.elapsed} live={rec.status === "recording"} tryNumber={Math.min(used + 1, TRIES_PER_DAY)} onStop={rec.stop} />;

  return (
    <Screen exercise={exercise}>
      <Intro exercise={exercise} prompt={null} />
      <div className="flex-1" />
      <div className="flex flex-col items-center gap-3 pt-6">
        <RecordButton state={rec.status === "checking" || rec.status === "unsupported" ? "disabled" : "idle"} onClick={() => void rec.start(null)} />
        <p className={`text-center text-[13px] leading-[1.3] ${rec.status === "error" || rec.status === "unsupported" ? "text-error" : "text-ink-2"}`} aria-live="polite">
          {rec.status === "unsupported" ? "This browser can't record audio. Open Mic Drop in Safari or Chrome." : rec.status === "error" ? rec.error : "Tap to start"}
        </p>
      </div>
    </Screen>
  );
}

/** One sentence at a time, tilted the way the voice should go. */
export function SirenCards({
  exercise,
  cards,
  elapsed,
  live,
  tryNumber,
  onStop,
}: {
  exercise: ExerciseRow;
  cards: SlideCard[];
  elapsed: number;
  live: boolean;
  tryNumber: number;
  onStop: () => void;
}) {
  const at = cardAt(cards, elapsed);
  const card = cards[at];
  const next = cards[at + 1];
  const up = card.slide === "up";
  const left = Math.max(0, Math.min(1, (card.end - elapsed) / (card.end - card.start)));
  return (
    <GameScreen exercise={exercise} title={exercise.title}>
      <div className="flex items-baseline justify-between gap-2 pt-3 text-[13px] leading-none text-ink-2 [@media(max-height:680px)]:pt-2">
        <span className="tabular">
          Sentence {at + 1} of {cards.length} · try {tryNumber}
        </span>
        <span className="tabular" role="timer">
          {formatShort(elapsed)} / {formatShort(cards[cards.length - 1].end)}
        </span>
      </div>
      <Board className="mt-3.5 flex max-h-[420px] min-h-[260px] flex-1 flex-col p-5">
        <div className="flex items-center gap-3 text-cream">
          <span className={`flex size-11 shrink-0 items-center justify-center rounded-full text-room-deep ${up ? "bg-gold" : "bg-cream"}`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={up ? "M6 18L18 6M9 6h9v9" : "M6 6l12 12M18 9v9H9"} />
            </svg>
          </span>
          <span className="flex flex-col gap-1.5">
            <span className="font-display text-xl font-medium leading-none">{WAY[card.slide].name}</span>
            <span className="text-[13px] leading-none text-cream/80">{WAY[card.slide].how}</span>
          </span>
        </div>
        <div className="flex flex-1 items-center py-4">
          <p key={at} aria-live="polite" className={`font-voice text-[27px] leading-[1.35] text-balance text-cream ${up ? "-rotate-6" : "rotate-6"}`}>
            {card.text}
          </p>
        </div>
        <p className="pb-2.5 text-[13px] leading-none text-cream/80">{next ? WAY[next.slide].next : "Last one"}</p>
        <div className="h-1 rounded-full bg-white/16" aria-hidden="true">
          <div className="h-full rounded-full bg-cream" style={{ width: `${left * 100}%` }} />
        </div>
      </Board>
      <div className="flex flex-col items-center gap-3.5 pt-5 [@media(max-height:680px)]:pt-4">
        <RecordButton size={76} state={live ? "recording" : "disabled"} onClick={onStop} />
        <p className="text-center text-[12.5px] leading-[1.3] text-ink-2" aria-live="polite">
          {!live ? "Allow the microphone to start" : next ? "The next sentence comes by itself" : "Last sentence. It stops by itself"}
        </p>
      </div>
    </GameScreen>
  );
}
