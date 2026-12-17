import Link from "next/link";
import { MicIcon } from "@/components/MicIcon";
import { type Dot, type Exercise, type Session, WEEK_DAYS } from "@/lib/home/model";
import { LABEL, type Metric, SCORE_MAX, WEAKEST_LINE } from "@/lib/scorecard/model";

// Stage (#59, was Home): this week's focus and today's exercise. The streak moved to Dashboard.
export type HomeData = {
  // null: no week running, so Home asks for a take to find one.
  focus: { metric: Metric; day: number; startScore: number | null; latestScore: number | null } | null;
  exercise: Exercise | null;
  // Today's passed session for that exercise: the card shows it ticked.
  passedToday: Session | null;
};

// Design: design/screens/Home-Today.html, Home-Done.html, Home-StreakBroken.html.
export function HomeView({ data }: { data: HomeData }) {
  return (
    <>
      {data.focus ? <FocusRow focus={data.focus} /> : <NoFocus />}
      {data.focus && data.exercise && <ExerciseCard exercise={data.exercise} passed={data.passedToday} />}
    </>
  );
}

export type StreakData = { streak: { title: string; hint: string | null }; dots: Dot[] };

/** The streak and this week's dots. On Dashboard since #59 (it was on Home). */
export function StreakRow({ streak, dots }: StreakData) {
  return (
    <section className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <Flame />
          <span className="font-display text-base font-medium leading-none tabular-nums">{streak.title}</span>
        </div>
        {streak.hint && <p className="text-[13px] leading-[1.35] text-ink-2">{streak.hint}</p>}
      </div>
      <WeekDots dots={dots} />
    </section>
  );
}

/** Monday to Sunday, ticked on the days an exercise was passed. */
export function WeekDots({ dots }: { dots: Dot[] }) {
  const done = dots.filter((d) => d.state === "done").length;
  return (
    <div className="flex justify-between" role="img" aria-label={`This week: ${done} ${done === 1 ? "day" : "days"} done`}>
      {dots.map((d) => (
        <div key={d.date} className="flex flex-col items-center gap-1.5">
          <DotMark state={d.state} />
          <span className="text-[11px] leading-none text-ink-2">{d.letter}</span>
        </div>
      ))}
    </div>
  );
}

function DotMark({ state }: { state: Dot["state"] }) {
  if (state === "done")
    return (
      <span className="flex size-[26px] items-center justify-center rounded-full bg-ink">
        <Tick className="stroke-on-ink" size={14} />
      </span>
    );
  if (state === "today") return <span className="size-[26px] rounded-full border-[1.5px] border-dashed border-ink" />;
  return <span className="size-[26px] rounded-full border border-line-strong" />;
}

function FocusRow({ focus }: { focus: NonNullable<HomeData["focus"]> }) {
  const { metric, day, startScore, latestScore } = focus;
  const moved = startScore !== null && latestScore !== null && latestScore !== startScore;
  return (
    <section className="flex flex-col gap-2.5 border-t border-line py-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-coral-text">
          This week’s focus
        </h2>
        <span className="text-xs leading-none text-ink-2">
          Day {day} of {WEEK_DAYS}
        </span>
      </div>
      <div className="flex items-baseline justify-between">
        <p className="font-display text-2xl font-medium leading-[1.1]">{LABEL[metric]}</p>
        {startScore !== null && (
          <p className="font-display text-base font-medium leading-none tabular-nums">
            {moved ? (
              <>
                <span className="text-ink-2">{startScore}</span> → {latestScore}
              </>
            ) : (
              startScore
            )}
            <span className="font-sans text-xs font-normal text-ink-2"> / {SCORE_MAX}</span>
          </p>
        )}
      </div>
      <div
        className="relative h-1 rounded-sm bg-off"
        role="img"
        aria-label={`Day ${day} of ${WEEK_DAYS}`}
      >
        <div className="absolute inset-y-0 left-0 rounded-sm bg-coral" style={{ width: `${(day / WEEK_DAYS) * 100}%` }} />
      </div>
      <p className="font-voice text-lg italic leading-[1.25]">{WEAKEST_LINE[metric]}</p>
    </section>
  );
}

function NoFocus() {
  return (
    <section className="flex flex-col gap-2.5 border-t border-line py-4">
      <h2 className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">This week’s focus</h2>
      <p className="font-display text-xl font-medium leading-[1.15]">Record a take to find your focus</p>
      <p className="text-[15px] leading-normal text-ink-2">
        Your weakest metric becomes the focus for the next 7 days, with an exercise for it each day.
      </p>
    </section>
  );
}

function ExerciseCard({ exercise, passed }: { exercise: Exercise; passed: Session | null }) {
  const minutes = Math.max(1, Math.round(exercise.duration_s / 60));
  const time = exercise.duration_s < 120 && exercise.duration_s % 60 !== 0 ? `${exercise.duration_s} s` : `${minutes} min`;
  return (
    <section className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-[18px]">
      <div className="flex items-center justify-between">
        <h2 className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">Today’s exercise</h2>
        <span className="text-xs leading-none text-ink-2">Focus: {LABEL[exercise.metric]}</span>
      </div>
      {passed ? (
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-full bg-up-tint">
            <Tick className="stroke-up" size={13} />
          </span>
          <p className="text-[15px] leading-[1.4]">
            <span className="font-medium">{exercise.title}</span>
            <span className="text-ink-2"> · passed{passed.result?.summary ? `, ${passed.result.summary}` : ""}</span>
          </p>
        </div>
      ) : (
        <>
          <p className="font-display text-[22px] font-medium leading-[1.1]">
            {exercise.title} · {time}
          </p>
          <p className="text-[15px] leading-normal text-ink-2">{exercise.instruction}</p>
          <Link
            href={`/exercise/${exercise.id}`}
            className="mt-1 flex h-[52px] items-center justify-center rounded-full bg-ink text-[15px] font-medium text-on-ink"
          >
            Start
          </Link>
        </>
      )}
    </section>
  );
}

/** The daily take, kept below the exercise (Record is the one yellow button). */
export function RecordCard({ first }: { first: boolean }) {
  return (
    <section className="mt-4 flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-2">{first ? "Today" : "Daily take"}</p>
        <h2 className="mt-2 font-display text-xl font-medium">{first ? "Your first take" : "Talk on a prompt"}</h2>
        <p className="mt-1.5 text-[15px] leading-normal text-ink-2">
          Talk for a minute or two on a prompt. Your scorecard opens right after.
        </p>
      </div>
      <Link
        href="/record"
        className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-spotlight text-[15px] font-medium text-ink"
      >
        <MicIcon size={20} />
        Record
      </Link>
    </section>
  );
}

export function Flame() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 2c1 3.5 5 5.5 5 10.5A5 5 0 0 1 7 12.5c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-6 1-9z"
        className="fill-spotlight stroke-ink"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Tick({ className, size }: { className: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
