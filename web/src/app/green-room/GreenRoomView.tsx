import Link from "next/link";
import { Eyebrow } from "@/components/ui/Badge";
import { durationText } from "@/lib/exercise/model";
import type { RoomExercise, RoomSection } from "@/lib/greenroom/lineup";
import { LABEL } from "@/lib/scorecard/model";
import { ScrollToHash } from "./ScrollToHash";
import { TryAgain } from "./TryAgain";

// Green Room (#82): every exercise, by metric, for extra practice. This week's focus comes first;
// today's exercise for it still lives on Stage. Each section has the metric as its id, so the
// Dashboard can link straight to one (/green-room#pause).
export function GreenRoomView({ sections }: { sections: RoomSection[] }) {
  if (!sections.some((s) => s.open.length || s.soon.length))
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-[15px] leading-normal text-ink-2">
          Couldn&rsquo;t load the exercises. Check your connection, then try again.
        </p>
        <TryAgain />
      </div>
    );
  return (
    <div className="flex flex-col gap-3.5">
      <p className="text-[15px] leading-normal text-ink-2">Extra practice, any time. Today&rsquo;s exercise is on Stage.</p>
      {sections.map((s) => (
        <Section key={s.metric} section={s} />
      ))}
      <ScrollToHash />
    </div>
  );
}

function Section({ section }: { section: RoomSection }) {
  const { metric, focus, open, soon } = section;
  if (!open.length && !soon.length) return null;
  return (
    <section
      id={metric}
      aria-labelledby={`${metric}-title`}
      className={`scroll-mt-4 rounded-2xl border bg-card p-4 ${focus ? "border-coral" : "border-line"}`}
    >
      <div className="flex flex-col gap-1.5 pb-1">
        {focus && <Eyebrow tone="coral">This week&rsquo;s focus</Eyebrow>}
        <h2 id={`${metric}-title`} className="font-display text-xl font-medium leading-[1.1]">
          {LABEL[metric]}
        </h2>
      </div>
      {open.length > 0 && (
        <ul className="flex flex-col">
          {open.map((e) => (
            <li key={e.id} className="border-b border-line last:border-b-0">
              <ExerciseLink exercise={e} />
            </li>
          ))}
        </ul>
      )}
      {soon.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-line pt-3">
          <Eyebrow>Coming soon</Eyebrow>
          <p className="text-[13px] leading-normal text-ink-2">{soon.map((e) => e.title).join(" · ")}</p>
        </div>
      )}
    </section>
  );
}

function ExerciseLink({ exercise }: { exercise: RoomExercise }) {
  return (
    <Link href={exercise.href} className="flex min-h-[64px] items-center gap-3 py-3">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[15px] font-medium leading-[1.25]">{exercise.title}</span>
          {exercise.onStage && (
            <span className="rounded-full bg-coral-tint px-2 py-1 text-[11px] font-medium leading-none text-coral-text">On Stage today</span>
          )}
        </span>
        <span className="text-[13px] leading-[1.35] text-ink-2">{exercise.instruction}</span>
      </span>
      <span className="tabular shrink-0 text-[13px] text-ink-2">{durationText(exercise.duration_s)}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-ink-2" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </Link>
  );
}
