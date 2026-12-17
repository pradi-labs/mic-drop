import Link from "next/link";
import { Flame, WeekDots } from "@/app/HomeView";
import {
  type FocusWeekRow,
  type MetricRow,
  type Point,
  RANGES,
  type Range,
  SCORE_MAX,
  shortDate,
  type Take,
  takeDate,
} from "@/lib/dashboard/model";
import { type Dot, WEEK_DAYS } from "@/lib/home/model";
import type { RangeSession, RangeSummary } from "@/lib/range/history";
import { LABEL } from "@/lib/scorecard/model";

export type DashboardData = {
  range: Range;
  streak: { current: number; longest: number };
  dots: Dot[];
  focus: FocusWeekRow | null; // the running week
  focusPoints: Point[]; // the focus metric over the range
  metrics: MetricRow[];
  weeks: FocusWeekRow[]; // every focus week, newest first
  takes: Take[]; // in the range, newest first
  anyTakes: boolean; // ever, not just in the range
  // Emotion range (#70): scored sessions in the range, newest first. Hidden until there's one.
  rangeSessions?: { shown: RangeSession[]; summary: RangeSummary; any: boolean };
};

// Design: design/screens/Progress.html, Progress-History.html, Progress-Empty.html (Progress is
// Dashboard since #59).
export function DashboardView({ data, base = "/dashboard" }: { data: DashboardData; base?: string }) {
  if (!data.anyTakes) return <Empty />;
  return (
    <>
      <RangeTabs range={data.range} base={base} />
      <StreakTiles {...data.streak} />
      <WeekDots dots={data.dots} />
      {data.focus && <FocusCard week={data.focus} points={data.focusPoints} />}
      <MetricList rows={data.metrics} range={data.range} />
      {data.rangeSessions?.any && <EmotionRange {...data.rangeSessions} range={data.range} />}
      {data.weeks.length > 0 && <FocusWeeks weeks={data.weeks} />}
      <PastTakes takes={data.takes} range={data.range} />
    </>
  );
}

function RangeTabs({ range, base }: { range: Range; base: string }) {
  return (
    <nav aria-label="Time range" className="grid grid-cols-3 rounded-full bg-off/60 p-[3px]">
      {(Object.keys(RANGES) as Range[]).map((r) => (
        <Link
          key={r}
          href={r === "7d" ? base : `${base}?range=${r}`}
          replace
          scroll={false}
          aria-current={r === range ? "page" : undefined}
          className={`flex h-9 items-center justify-center rounded-full text-[13px] leading-none ${
            r === range ? "bg-card font-medium text-ink shadow-[0_1px_2px_rgba(28,26,32,0.08)]" : "text-ink-2"
          }`}
        >
          {RANGES[r]}
        </Link>
      ))}
    </nav>
  );
}

function StreakTiles({ current, longest }: { current: number; longest: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 pt-5 pb-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs leading-none text-ink-2">Current streak</span>
        <span className="flex items-center gap-1.5 font-display text-[26px] font-medium leading-none tabular-nums">
          <Flame />
          {current}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs leading-none text-ink-2">Longest streak</span>
        <span className="font-display text-[26px] font-medium leading-none tabular-nums">{longest}</span>
      </div>
    </div>
  );
}

function OutOf({ from, to }: { from: number | null; to: number | null }) {
  if (from == null && to == null) return null;
  return (
    <span className="tabular-nums">
      {from != null && to != null && to !== from ? (
        <>
          <span className="text-ink-2">{from}</span> → {to}
        </>
      ) : (
        (to ?? from)
      )}
    </span>
  );
}

function FocusCard({ week, points }: { week: FocusWeekRow; points: Point[] }) {
  return (
    <section className="mt-6 flex flex-col gap-2.5 border-t border-line pt-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-coral-text">
          Focus · {LABEL[week.metric]}
        </h2>
        <span className="text-xs leading-none text-ink-2">
          Day {week.day} of {WEEK_DAYS}
        </span>
      </div>
      {week.start != null && (
        <p className="font-display text-base font-medium leading-none">
          <OutOf from={week.start} to={week.end} />
          <span className="font-sans text-xs font-normal text-ink-2"> / {SCORE_MAX}</span>
        </p>
      )}
      <Chart points={points} label={LABEL[week.metric]} />
    </section>
  );
}

const W = 350;
const H = 150;
const TOP = 12;
const BOTTOM = 126;
const y = (score: number) => BOTTOM - (score / SCORE_MAX) * (BOTTOM - TOP);
const xs = (n: number) => (n === 1 ? [W / 2] : Array.from({ length: n }, (_, i) => 10 + (i * (W - 40)) / (n - 1)));

/** The focus metric, one point per take, out of 10. Fewer than 3 points says so. */
function Chart({ points, label }: { points: Point[]; label: string }) {
  if (points.length === 0)
    return <p className="py-6 text-[15px] leading-normal text-ink-2">No {label.toLowerCase()} score in this range yet.</p>;
  const x = xs(points.length);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x[i].toFixed(1)} ${y(p.score).toFixed(1)}`).join(" ");
  const first = points[0].score;
  const last = points.at(-1)!.score;
  return (
    <figure className="flex flex-col gap-1.5">
      <svg
        width="100%"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${label} over the last ${points.length} ${points.length === 1 ? "take" : "takes"}, from ${first} to ${last} out of ${SCORE_MAX}`}
      >
        {[0, 5, 10].map((g) => (
          <g key={g}>
            <line x1="0" y1={y(g)} x2={W} y2={y(g)} className="stroke-line" strokeWidth="1" />
            <text x={W} y={y(g) - 4} textAnchor="end" fontSize="10" className="fill-ink-2">
              {g}
            </text>
          </g>
        ))}
        {points.length > 1 && <path d={path} fill="none" className="stroke-coral" strokeWidth="2" strokeLinejoin="round" />}
        {points.map((p, i) => {
          const latest = i === points.length - 1;
          return (
            <circle
              key={i}
              cx={x[i]}
              cy={y(p.score)}
              r={latest ? 5 : 3.5}
              className={latest ? "fill-coral stroke-coral" : "fill-card stroke-coral"}
              strokeWidth="1.8"
            />
          );
        })}
      </svg>
      <figcaption className="flex justify-between text-[11px] leading-none text-ink-2">
        <span>{shortDate(points[0].date)}</span>
        {points.length > 1 && <span>{shortDate(points.at(-1)!.date)}</span>}
      </figcaption>
      {points.length < 3 && (
        <p className="pt-2 text-[13px] leading-[1.35] text-ink-2">
          {points.length === 1
            ? "One dot isn’t a line yet. Three takes and your chart wakes up."
            : "Two dots. One more take and your chart wakes up."}
        </p>
      )}
    </figure>
  );
}

function Sparkline({ points, coral }: { points: Point[]; coral: boolean }) {
  if (points.length < 2) return <span className="w-16" />;
  // Scaled to the row's own spread (at least 2 points), so a one-point rise is visible.
  const lo = Math.min(...points.map((p) => p.score));
  const span = Math.max(2, Math.max(...points.map((p) => p.score)) - lo);
  const step = 64 / (points.length - 1);
  const d = points.map((p, i) => `${i ? "L" : "M"}${(i * step).toFixed(1)} ${(19 - ((p.score - lo) / span) * 16).toFixed(1)}`).join(" ");
  return (
    <svg width="64" height="22" viewBox="0 0 64 22" aria-hidden="true">
      <path d={d} fill="none" className={coral ? "stroke-coral" : "stroke-ink"} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MetricList({ rows, range }: { rows: MetricRow[]; range: Range }) {
  return (
    <section className="mt-6" aria-label={`Each metric, ${RANGES[range].toLowerCase()}`}>
      <h2 className="pb-2 text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
        Out of {SCORE_MAX}, first → latest
      </h2>
      {rows.map((r) => (
        <div key={r.metric} className="flex items-center gap-3 border-t border-line py-3">
          <div className="flex flex-1 items-center gap-1.5 font-display text-[15px] font-medium leading-[1.2]">
            {LABEL[r.metric]}
            {r.best && <Star />}
          </div>
          <Sparkline points={r.points} coral={false} />
          <div className="w-16 text-right text-sm font-medium leading-none">
            {r.latest == null ? <span className="font-normal text-ink-2">–</span> : <OutOf from={r.first} to={r.latest} />}
          </div>
        </div>
      ))}
    </section>
  );
}

// Emotion range sessions: the Range score over time, then each session with its 3 emotions.
// Violet would mean judgement, but this is history, so it stays ink like the metric rows.
function EmotionRange({ shown, summary, range }: { shown: RangeSession[]; summary: RangeSummary; range: Range }) {
  return (
    <section className="mt-8" aria-label={`Emotion range, ${RANGES[range].toLowerCase()}`}>
      <div className="flex items-center gap-3 pb-3">
        <h2 className="flex-1 text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">Emotion range</h2>
        <Sparkline points={summary.points} coral={false} />
        <div className="w-16 text-right text-sm font-medium leading-none">
          <OutOf from={summary.first} to={summary.latest} />
        </div>
      </div>
      {shown.length === 0 && (
        <p className="border-t border-line py-3 text-sm text-ink-2">No range sessions in the last {RANGES[range].toLowerCase()}.</p>
      )}
      {shown.map((s) => (
        <Link key={s.id} href={`/range/${s.id}`} className="flex items-center gap-3 border-t border-line py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-medium leading-[1.3]">{takeDate(s.date)}</span>
            {s.emotions.length > 0 && <span className="truncate text-[13px] leading-[1.3] text-ink-2">{s.emotions.join(" · ")}</span>}
          </div>
          <span className={`flex shrink-0 items-center gap-1 text-sm font-medium tabular-nums ${s.passed ? "text-up" : ""}`}>
            {s.passed && <Tick />}
            {s.score}
            <span className="text-xs font-normal text-ink-2">/ {SCORE_MAX}</span>
            {s.passed && <span className="sr-only">, passed</span>}
          </span>
          <Chevron />
        </Link>
      ))}
    </section>
  );
}

function FocusWeeks({ weeks }: { weeks: FocusWeekRow[] }) {
  const ticks = weeks.filter((w) => w.day == null && w.start != null && w.end != null && w.end > w.start).length;
  return (
    <section className="mt-8">
      <h2 className="pb-3 text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">Focus weeks</h2>
      {weeks.map((w) => {
        const up = w.start != null && w.end != null && w.end > w.start;
        return (
          <div key={w.startDate} className="flex items-center justify-between gap-3 border-t border-line py-3 text-sm leading-[1.3]">
            <span>
              Week of {shortDate(w.startDate)} · {LABEL[w.metric]}
            </span>
            {w.day != null ? (
              <span className="text-ink-2">In progress</span>
            ) : (
              <span className={`flex items-center gap-1 ${up ? "text-up" : "text-ink-2"}`}>
                {up && <Tick />}
                {w.start != null || w.end != null ? <OutOf from={w.start} to={w.end} /> : "No takes"}
              </span>
            )}
          </div>
        );
      })}
      {ticks > 0 && (
        <p className="border-t border-line pt-4 font-voice text-[22px] italic leading-[1.25]">
          {ticks === 1 ? "One week, one tick. Keep going." : `${words(ticks)} weeks, ${words(ticks).toLowerCase()} ticks. The front row is impressed.`}
        </p>
      )}
    </section>
  );
}

const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const words = (n: number) => WORDS[n] ?? String(n);

function PastTakes({ takes, range }: { takes: Take[]; range: Range }) {
  return (
    <section className="mt-8">
      <h2 className="pb-3 text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">Past takes</h2>
      {takes.length === 0 && (
        <p className="border-t border-line py-3 text-sm text-ink-2">No takes in the last {RANGES[range].toLowerCase()}.</p>
      )}
      {takes.map((t) => (
        <Link
          key={t.id}
          href={`/scorecard/${t.id}`}
          className="flex items-center gap-3 border-t border-line py-3"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-medium leading-[1.3]">{takeDate(t.date)}</span>
            {t.prompt && <span className="truncate text-[13px] leading-[1.3] text-ink-2">{t.prompt}</span>}
          </div>
          {t.weakest && (
            <span className="shrink-0 text-xs leading-none text-coral-text">
              Weakest: {LABEL[t.weakest]} {t.scores[t.weakest]}
            </span>
          )}
          <Chevron />
        </Link>
      ))}
    </section>
  );
}

function Empty() {
  return (
    <section className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-center gap-3">
        <p className="font-voice text-[28px] italic leading-[1.2]">Your progress starts with one take.</p>
        <p className="text-[15px] leading-normal text-ink-2">
          Record a take on Stage. Your scores, streak and focus weeks show up here.
        </p>
      </div>
      <Link
        href="/"
        className="flex h-[52px] items-center justify-center rounded-full border border-line-strong bg-card text-[15px] font-medium"
      >
        Go to Stage
      </Link>
    </section>
  );
}

function Star() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" className="fill-spotlight stroke-[#B88A00]" strokeWidth="1.6" strokeLinejoin="round" aria-label="Most improved">
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" />
    </svg>
  );
}

function Tick() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="stroke-up" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="shrink-0 stroke-ink-2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
