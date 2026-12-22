import Link from "next/link";
import { PendingTake } from "@/app/record/SendAgain";
import { Backdrop } from "@/components/stage/Backdrop";
import { PerformanceRope } from "@/components/stage/PerformanceRope";
import { Eyebrow } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { DayChart } from "@/components/ui/LineChart";
import { MicLink } from "@/components/ui/RecordButton";
import { durationText, type Figure } from "@/lib/exercise/model";
import type { Exercise } from "@/lib/home/model";
import { LABEL, type Metric, SCORE_MAX } from "@/lib/scorecard/model";
import { weekDelta } from "@/lib/stage/model";

// Stage (design v2): today's line, this week's focus with today's exercise behind one yellow
// mic, the focus metric day by day, and the rope that starts the weekly Performance.
// Design: Stage-Today, Stage-Quote, Stage-Done, Stage-PerfDone.

export type StageData = {
  twister: string; // today's tongue twister (#122)
  // null: no focus yet (before the first scored take).
  focus: {
    metric: Metric;
    day: number; // 1 (Monday) to 7
    startScore: number | null;
    nowScore: number | null;
    days: (number | null | undefined)[]; // Monday to Sunday
  } | null;
  exercise: Exercise | null;
  // Today's pass: the card shows it ticked, with the number.
  passedToday: { figure: Figure | null } | null;
  performanceDone: boolean;
};

const fmt = (v: number) => (Math.round(v * 10) / 10).toString();

// `ropeHref`: the dev preview's own Performance, which needs no sign-in.
export function StageView({ data, ropeHref }: { data: StageData; ropeHref?: string }) {
  return (
    <main className="relative flex flex-1 flex-col overflow-hidden">
      <Backdrop />
      <h1 className="sr-only">Stage</h1>
      <PerformanceRope done={data.performanceDone} href={ropeHref} />
      <div className="relative flex flex-1 flex-col gap-3.5 pt-16 pr-[54px] pb-6 pl-5">
        <TwisterLine text={data.twister} />
        <div className="h-1" />
        {data.focus ? (
          <>
            <FocusCard focus={data.focus} exercise={data.exercise} passed={data.passedToday} />
            <WeekCard metric={data.focus.metric} days={data.focus.days} />
          </>
        ) : (
          <NoFocus />
        )}
        <PendingTake />
      </div>
    </main>
  );
}

// The longest ones (Peter Piper) are set smaller, so today's exercise stays near the top.
function TwisterLine({ text }: { text: string }) {
  const size = text.length > 150 ? "text-[17px]" : text.length > 75 ? "text-[20px]" : "text-[23px]";
  return (
    <figure className="flex flex-col gap-2 px-3 text-center">
      <blockquote className={`font-voice italic leading-[1.25] text-balance ${size}`}>{text}</blockquote>
      <figcaption>
        <Eyebrow>Today’s tongue twister</Eyebrow>
      </figcaption>
    </figure>
  );
}

const CARD = "rounded-[18px] border border-line bg-card p-4 shadow-[0_1px_0_rgba(110,31,38,0.06)]";

function FocusCard({
  focus,
  exercise,
  passed,
}: {
  focus: NonNullable<StageData["focus"]>;
  exercise: Exercise | null;
  passed: StageData["passedToday"];
}) {
  const { metric, day, startScore, nowScore } = focus;
  return (
    <section className={CARD} aria-label="This week’s focus">
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <Eyebrow tone="coral">This week’s focus</Eyebrow>
          <span className="text-[11px] leading-none text-ink-2">Day {day} of 7</span>
        </div>
        <h2 className="font-display text-2xl font-medium leading-none">{LABEL[metric]}</h2>
        {startScore != null && (
          <p className="tabular text-[13px] leading-[1.3] text-ink-2">
            Started at {fmt(startScore)}
            {nowScore != null && ` · now ${fmt(nowScore)}`} / {SCORE_MAX}
          </p>
        )}
      </div>
      <div
        className="relative my-3.5 h-1 rounded-[2px] bg-off"
        role="img"
        aria-label={`Day ${day} of 7 of this week`}
      >
        <div className="absolute inset-y-0 left-0 rounded-[2px] bg-coral" style={{ width: `${Math.round((day / 7) * 100)}%` }} />
      </div>
      {exercise && (
        <div className="flex items-center justify-between gap-3 border-t border-line pt-3.5">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs leading-none text-ink-2">Today’s exercise</span>
            {passed ? (
              <>
                <span className="font-display text-lg font-medium leading-[1.1]">{exercise.title} passed</span>
                <span className="tabular text-[13px] leading-[1.35] text-ink-2">
                  {passed.figure ? `${passed.figure.number} ${passed.figure.unit}. ` : ""}Done for today, see you tomorrow.
                </span>
              </>
            ) : (
              <>
                <span className="font-display text-lg font-medium leading-[1.1]">
                  {exercise.title} · {durationText(exercise.duration_s)}
                </span>
                <span className="text-[13px] leading-[1.35] text-ink-2">{exercise.instruction}</span>
              </>
            )}
          </div>
          {passed ? (
            <span className="flex shrink-0 flex-col items-center gap-1.5">
              <Link
                href={`/exercise/${exercise.id}`}
                aria-label="See today’s result"
                className="flex size-[72px] items-center justify-center rounded-full bg-up-tint"
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--color-up)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </Link>
              <span className="text-[11px] font-medium leading-none" aria-hidden="true">
                Done today
              </span>
            </span>
          ) : (
            <MicLink href={`/exercise/${exercise.id}`} label={`Start the ${exercise.title} exercise`} />
          )}
        </div>
      )}
    </section>
  );
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function WeekCard({ metric, days }: { metric: Metric; days: (number | null | undefined)[] }) {
  const delta = weekDelta(days);
  const said = days
    .map((v, i) => (typeof v === "number" ? `${DAY_NAMES[i]} ${fmt(v)}` : null))
    .filter(Boolean)
    .join(", ");
  return (
    <section className={CARD} aria-label={`${LABEL[metric]} this week`}>
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-[15px] font-medium leading-[1.2]">{LABEL[metric]} this week</h2>
        {delta && (
          <p className={`tabular text-[13px] font-medium leading-none ${delta.startsWith("down") ? "text-ink-2" : "text-up"}`}>{delta}</p>
        )}
      </div>
      <div className="pt-3">
        <DayChart
          days={days}
          label={said ? `${LABEL[metric]} scores this week: ${said}` : `No ${LABEL[metric]} scores yet this week`}
        />
      </div>
    </section>
  );
}

function NoFocus() {
  return (
    <section className={`${CARD} flex flex-col gap-3`}>
      <Eyebrow>This week’s focus</Eyebrow>
      <p className="font-display text-xl font-medium leading-[1.2]">Let’s find your focus.</p>
      <p className="text-[13px] leading-[1.4] text-ink-2">
        Talk for about two minutes. We score all five and pick the one to work on this week.
      </p>
      <ButtonLink href="/record">Record your first take</ButtonLink>
    </section>
  );
}
