import { TwisterRows } from "@/components/TwisterRows";
import { Button, ButtonLink } from "@/components/ui/Button";
import type { ExerciseRow, Outcome } from "@/lib/exercise/model";
import { TRIES_PER_DAY } from "@/lib/stage/model";
import { GameScreen } from "./GameBoard";

/** How the twister went (#165): clear words and speed, then one thing to do. The same for a pass and a miss. */
export function TwisterResult({ exercise, outcome, tryNumber, onAgain, onDone }: { exercise: ExerciseRow; outcome: Outcome; tryNumber: number; onAgain: () => void; onDone?: () => void }) {
  const { passed, twister, figure, summary } = outcome;
  const left = Math.max(0, TRIES_PER_DAY - tryNumber);
  const title = passed ? "Clean and quick." : !left ? "That’s it for today." : passed === null ? "Let’s try that again." : "So close.";
  // Nothing was heard: the summary says to try again, which the last try can't.
  const note = passed ? null : passed === null && !left ? "We couldn’t hear the twister this time." : (figure?.tip ?? summary);
  return (
    <GameScreen exercise={exercise} title={title}>
      <div role="status" className="flex flex-col gap-4 pt-5">
        {twister && <TwisterRows score={twister} />}
        {note && <p className="text-[15px] leading-[1.4]">{note}</p>}
      </div>
      <div className="flex-1" />
      <div className="flex flex-col gap-2.5 pt-6">
        {passed && onDone ? (
          <Button onClick={onDone}>Done for today</Button>
        ) : passed || !left ? (
          <ButtonLink href="/green-room">Back to the Green Room</ButtonLink>
        ) : (
          <Button onClick={onAgain}>Try again</Button>
        )}
        <p className="text-center text-[13px] leading-normal text-ink-2">{passed || !left ? "A new twister comes tomorrow." : `${left} ${left === 1 ? "try" : "tries"} left today`}</p>
      </div>
    </GameScreen>
  );
}
