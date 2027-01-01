import { PaceBars } from "@/components/PaceBars";
import { StoryMoments } from "@/components/StoryMoments";
import { TwisterRows } from "@/components/TwisterRows";
import { ButtonLink } from "@/components/ui/Button";
import { GROUP_LABEL, type ExerciseRow } from "@/lib/exercise/model";
import type { PaceRow, StoryLine } from "@/lib/exercise/rush";
import type { TwisterScore } from "@/lib/exercise/twister";
import { TRIES_PER_DAY } from "@/lib/stage/model";
import { ExerciseBack } from "./ExerciseBack";

// An exercise that's finished for today: passed, or all its tries used. No recorder, so a 4th
// try (or one after a pass) can't start; tomorrow it opens as usual.
export function ExerciseDone({ exercise, passed, summary, cards = null, story = null, note = null, twister = null }: { exercise: ExerciseRow; passed: boolean; summary: string | null; cards?: PaceRow[] | null; story?: StoryLine[] | null; note?: string | null; twister?: TwisterScore | null }) {
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-8">
      <header className="-mx-2.5 flex items-center justify-between gap-2">
        <ExerciseBack />
        <span className="rounded-full border border-coral px-[9px] py-1.5 text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-coral-text">
          {GROUP_LABEL[exercise.metric]}
        </span>
      </header>
      <section className="flex flex-col items-start gap-3.5 pt-6" role="status">
        <span className={`rounded-full px-2.5 py-[7px] text-[13px] font-medium leading-none ${passed ? "bg-up-tint text-up" : "bg-muted"}`}>
          {passed ? "Passed today" : `${TRIES_PER_DAY} of ${TRIES_PER_DAY} tries today`}
        </span>
        <h1 className="font-voice text-[30px] italic leading-[1.25]">{passed ? "Done for today." : "That’s it for today."}</h1>
        {twister ? <TwisterRows score={twister} /> : summary && <p className="font-display text-xl font-medium leading-[1.3]">{summary}</p>}
        <p className="text-[15px] leading-normal text-ink-2">
          {passed ? `${exercise.title} opens again tomorrow.` : "The streak picks up with tomorrow’s pass."}
        </p>
      </section>
      {cards && (
        <div className="py-7">
          <PaceBars rows={cards} note={note} />
        </div>
      )}
      {story && (
        <div className="py-7">
          <StoryMoments lines={story} />
        </div>
      )}
      <div className="flex-1" />
      <ButtonLink href="/">Back to Stage</ButtonLink>
    </main>
  );
}
