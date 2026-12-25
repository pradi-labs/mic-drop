import { Button, ButtonLink } from "@/components/ui/Button";
import { RecordButton } from "@/components/ui/RecordButton";
import type { ExerciseRow, Outcome } from "@/lib/exercise/model";
import { ROUNDS } from "@/lib/game/rounds";
import { formatShort } from "@/lib/recorder/take";
import { Board, GameScreen, Stat } from "./GameBoard";

const TITLE = "Twister of the day";
const MIN_ROUND_S = 1; // a second tap sooner than this is a double tap

/**
 * The tongue twister while it records (#136): three rounds, each one faster. You tap the next
 * round yourself. The phone can't tell which word you're on or how clean it was, so the board
 * doesn't guess: the check says that afterwards.
 */
export function TwisterGame({
  exercise,
  text,
  rounds,
  elapsed,
  live,
  onRound,
  onStop,
}: {
  exercise: ExerciseRow;
  text: string;
  rounds: number[];
  elapsed: number;
  live: boolean;
  onRound: () => void;
  onStop: () => void;
}) {
  const at = rounds.length;
  const next = ROUNDS[at + 1];
  // Smaller on short phones, so the stop button stays on the screen with every twister.
  const size =
    text.length > 150
      ? "text-[21px] [@media(max-height:680px)]:text-[18px]"
      : text.length > 90
        ? "text-[27px] [@media(max-height:680px)]:text-[21px]"
        : "text-[34px] [@media(max-height:680px)]:text-[24px]";
  return (
    <GameScreen exercise={exercise} title={TITLE} line="Lips, teeth, tip of the tongue. Three rounds, each one faster.">
      <Board className="mt-3.5 flex max-h-[400px] flex-1 flex-col gap-4 p-3.5 [@media(max-height:680px)]:gap-2">
        <div className="flex justify-between">
          <Stat label="Round">
            {at + 1} / {ROUNDS.length}
          </Stat>
          <Stat label="Time">{formatShort(elapsed)}</Stat>
        </div>
        <p className={`flex-1 px-2 pt-2 font-voice italic leading-[1.2] text-cream ${size}`}>{text}</p>
        <div className="flex gap-2">
          {ROUNDS.map((name, i) => {
            const body = (
              <>
                <span className="font-display text-[15px] font-medium leading-none">{i + 1}</span>
                <span className="text-[10.5px] leading-none text-cream/80">{name}</span>
                <span className="text-[11px] font-medium leading-none">{i < at ? "Done ✓" : i === at ? "Now" : i === at + 1 ? "Tap next" : "Then"}</span>
              </>
            );
            const box = "flex min-h-[62px] flex-1 flex-col items-center justify-center gap-1.5 rounded-[12px] border px-1.5 text-cream";
            return i === at + 1 ? (
              <button key={name} type="button" disabled={!live || elapsed - (rounds.at(-1) ?? 0) < MIN_ROUND_S} onClick={onRound} aria-label={`Start round ${i + 1}, ${name.toLowerCase()}`} className={`${box} border-white/40 bg-white/16`}>
                {body}
              </button>
            ) : (
              <span key={name} aria-current={i === at ? "step" : undefined} className={`${box} ${i === at ? "border-footlight/60 bg-footlight/18" : "border-white/12 bg-white/8"}`}>
                {body}
              </span>
            );
          })}
        </div>
      </Board>
      <div className="flex flex-col items-center gap-3.5 pt-5 [@media(max-height:680px)]:pt-4">
        <RecordButton size={76} state={live ? "recording" : "disabled"} onClick={onStop} />
        <p className="text-center text-[12.5px] leading-[1.3] text-ink-2" aria-live="polite">
          {!live ? "Allow the microphone to start" : next ? `Recording round ${at + 1}. Said it once? Tap ${at + 2} for ${next.toLowerCase()}` : "Recording round 3 · fast. Then stop"}
        </p>
      </div>
    </GameScreen>
  );
}

// Left, top (% of the board), turn, colour.
const CONFETTI = [
  [9, 9, 20, "var(--color-spotlight)"],
  [86, 16, -30, "var(--cream)"],
  [23, 94, 40, "var(--color-coral)"],
  [77, 91, -10, "var(--color-spotlight)"],
  [51, 7, 60, "#9BE3BE"],
  [94, 58, 15, "var(--footlight)"],
  [5, 61, -45, "var(--cream)"],
] as const;

/** A clean twister: stars for how clear it was, and the pace of each round. */
export function TwisterResult({ exercise, outcome, paces, streak, onDone }: { exercise: ExerciseRow; outcome: Outcome; paces: number[] | null; streak: number; onDone?: () => void }) {
  const clear = parseInt(outcome.figure?.number ?? "", 10) || 0;
  const stars = clear >= 95 ? 3 : 2; // a pass is 85% or more
  return (
    <GameScreen exercise={exercise} title={TITLE}>
      <Board className="mt-4 flex min-h-[360px] flex-col items-center justify-center gap-3.5 px-6 py-8 text-center">
        {CONFETTI.map(([left, top, turn, color]) => (
          <span key={`${left}-${top}`} aria-hidden="true" className="absolute h-[10px] w-[5px] rounded-[2px] opacity-85" style={{ left: `${left}%`, top: `${top}%`, background: color, transform: `rotate(${turn}deg)` }} />
        ))}
        <span role="img" aria-label={`${stars} of 3 stars`} className="flex gap-1.5">
          {[1, 2, 3].map((n) => (
            <svg key={n} width="30" height="30" viewBox="0 0 24 24" className={n <= stars ? "fill-spotlight stroke-gold-dark" : "fill-white/10 stroke-white/30"} strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" />
            </svg>
          ))}
        </span>
        <p role="status" className="font-voice text-[40px] italic leading-[1.05] text-cream">
          {clear === 100 ? "Not a single tangle." : "Clean and quick."}
        </p>
        <p className="tabular text-sm leading-[1.45] text-cream/80">
          {outcome.figure ? `${outcome.figure.number} ${outcome.figure.unit}. ${outcome.figure.tip ?? ""}` : outcome.summary}
        </p>
        {paces && (
          <div className="flex flex-col items-center gap-2 pt-1.5">
            <span className="flex flex-wrap justify-center gap-2">
              {ROUNDS.map((name, i) => (
                <span key={name} className="tabular rounded-[12px] border border-white/14 bg-white/10 px-2.5 py-2 text-xs font-medium leading-[1.2] text-cream">
                  {name} {paces[i]}
                </span>
              ))}
            </span>
            <span className="text-xs leading-[1.3] text-cream/80">Words a minute, timed by your taps</span>
          </div>
        )}
      </Board>
      <div className="flex items-center gap-2.5 pt-5">
        <svg width="18" height="18" viewBox="0 0 24 24" className="fill-spotlight stroke-ink" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22c4 0 7-2.7 7-6.6 0-3.4-2.2-5.3-3.6-7.4-.6 1.6-1.5 2.6-2.7 3C13 7.6 11.6 4.6 9 2c.3 3.4-1.4 5.5-3 7.4C4.6 11 4 12.6 4 15.4 4 19.3 7.6 22 12 22z" />
        </svg>
        <span className="text-[15px] font-medium leading-[1.2]">
          Twister streak: {streak} {streak === 1 ? "day" : "days"}
        </span>
      </div>
      <p className="pt-2 text-[13px] leading-[1.4] text-ink-2">Tomorrow&rsquo;s twister unlocks at midnight.</p>
      <div className="flex-1" />
      <div className="pt-5">{onDone ? <Button onClick={onDone}>Done for today</Button> : <ButtonLink href="/green-room">Back to the Green Room</ButtonLink>}</div>
    </GameScreen>
  );
}
