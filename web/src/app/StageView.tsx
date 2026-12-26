import Link from "next/link";
import { PendingTake } from "@/app/record/SendAgain";
import { PerformanceRope } from "@/components/stage/PerformanceRope";
import { Eyebrow } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { MeasureChart } from "@/components/ui/LineChart";
import { MicLink } from "@/components/ui/RecordButton";
import { durationText, type Figure } from "@/lib/exercise/model";
import type { Exercise } from "@/lib/home/model";
import { LABEL, type Metric, SCORE_MAX } from "@/lib/scorecard/model";
import { type MeasureChartData, measureDelta, MOVE_ON_SCORE } from "@/lib/stage/model";

// Stage (design v2): today's line, this week's focus with today's exercise behind one yellow
// mic, the focus metric day by day, and the rope that starts the weekly Performance.
// Design: Stage-Today, Stage-Quote, Stage-Done, Stage-PerfDone.

export type StageData = {
  twister: string; // today's tongue twister (#122)
  // null: no focus yet (before the first scored take).
  focus: {
    metric: Metric;
    day: number; // 1 to 7, from the day the focus started (#116)
    startScore: number | null;
    nowScore: number | null;
    chart: MeasureChartData | null; // the exercise's own number, day by day; null before a try
  } | null;
  exercise: Exercise | null;
  // Today's pass: the card shows it ticked, with the number.
  passedToday: { figure: Figure | null } | null;
  nextPerformance: string | null; // the day the next Performance opens, while it's still to come
};

const fmt = (v: number) => (Math.round(v * 10) / 10).toString();

// `ropeHref`: the dev preview's own Performance, which needs no sign-in.
export function StageView({ data, ropeHref }: { data: StageData; ropeHref?: string }) {
  return (
    <main className="relative flex flex-1 flex-col overflow-hidden">
      <h1 className="sr-only">Stage</h1>
      <PerformanceRope next={data.nextPerformance} href={ropeHref} />
      <div className="relative flex flex-1 flex-col gap-3.5 pt-16 pr-[54px] pb-6 pl-5">
        <TwisterLine text={data.twister} />
        <div className="h-1" />
        {data.focus ? (
          <>
            <FocusCard focus={data.focus} exercise={data.exercise} passed={data.passedToday} />
            {data.exercise && <TriesCard exercise={data.exercise} chart={data.focus.chart} />}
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
        {/* Why it can stay the same after a Performance (#144). The 4 weeks: MAX_FOCUS_DAYS in the analysis. */}
        {startScore != null && startScore < MOVE_ON_SCORE && (
          <p className="text-[13px] leading-[1.35] text-ink-2">
            Your focus until a performance scores it {MOVE_ON_SCORE}, for up to 4 weeks.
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

/** The exercise's own number on each of the focus's 7 days (#116), not the Dashboard's score. */
function TriesCard({ exercise, chart }: { exercise: Exercise; chart: MeasureChartData | null }) {
  const delta = chart ? measureDelta(chart) : null;
  const said = chart
    ? chart.days
        .filter((d) => typeof d.value === "number")
        .map((d) => `${d.label} ${fmt(d.value as number)}`)
        .join(", ")
    : "";
  return (
    <section className={CARD} aria-label={`${exercise.title}, day by day`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-display text-[15px] font-medium leading-[1.2]">{exercise.title}</h2>
          {chart && <span className="text-xs leading-none text-ink-2">Best try each day, {chart.unit}</span>}
        </div>
        {delta && <p className={`tabular shrink-0 pt-0.5 text-[13px] font-medium leading-none ${delta.good ? "text-up" : "text-ink-2"}`}>{delta.text}</p>}
      </div>
      {chart ? (
        <div className="pt-3">
          <MeasureChart days={chart.days} goal={chart.goal} label={said ? `${exercise.title}, ${chart.unit}: ${said}` : `No ${exercise.title} tries yet`} />
        </div>
      ) : (
        <p className="pt-2 text-[13px] leading-[1.35] text-ink-2">Your best try each day shows here, against the goal.</p>
      )}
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
