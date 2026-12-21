"use client";

import { useState } from "react";
import { SCORE_MAX } from "@/lib/scorecard/model";

// Line charts (design v2). WeeklyChart: a metric's weekly average over the last weeks, scaled
// to its own range (Dash-Full), with a tap-a-point tooltip (Dash-Tapped). DayChart: the focus
// metric day by day on the full 0 to 10 scale, future days as grey dots. MeasureChart: Stage's
// graph (#116), the exercise's own number on each day of the focus, against its goal.

export type Tone = "ink" | "coral" | "violet";
const STROKE: Record<Tone, string> = { ink: "var(--color-ink)", coral: "var(--color-coral)", violet: "var(--color-violet)" };

const fmt = (v: number) => (Math.round(v * 10) / 10).toString();

// ---------- Weekly ----------

const W = 318;
const TOP = 16;
// Full cards (Strongest, Weakest) are 86 tall; the rest are compact, 64 (Dash-Full).
const SIZES = { full: { H: 86, BOTTOM: 78 }, compact: { H: 64, BOTTOM: 56 } };
const X0 = 8;
const X1 = 310;
// The card's own range, a little wider than its points (design: 0.6 below, 0.4 above, out of 5).
const PAD_BELOW = 0.12 * SCORE_MAX;
const PAD_ABOVE = 0.08 * SCORE_MAX;

export type WeekPoint = { label: string; value: number };

/** The y range a card shows for these values: "Score 2.6 to 4.5". */
export function chartRange(values: number[]): [number, number] {
  const lo = Math.max(0, Math.min(...values) - PAD_BELOW);
  const hi = Math.min(SCORE_MAX, Math.max(...values) + PAD_ABOVE);
  return [Math.round(lo * 10) / 10, Math.round(hi * 10) / 10];
}

export function WeeklyChart({
  points,
  tone = "ink",
  label,
  showRange = true,
  compact = false,
  caption = "weekly average",
}: {
  points: WeekPoint[]; // oldest first
  tone?: Tone;
  label: string; // the chart's summary for screen readers
  showRange?: boolean;
  compact?: boolean;
  caption?: string; // what a point is: "weekly average", "each performance" (#96)
}) {
  const { H, BOTTOM } = SIZES[compact ? "compact" : "full"];
  const [tapped, setTapped] = useState<number | null>(null);
  if (points.length === 0) return null;
  const [lo, hi] = chartRange(points.map((p) => p.value));
  const span = hi - lo || 1;
  const x = (i: number) => (points.length === 1 ? (X0 + X1) / 2 : X0 + ((X1 - X0) * i) / (points.length - 1));
  const y = (v: number) => TOP + ((hi - v) / span) * (BOTTOM - TOP);
  const xy = points.map((p, i) => [x(i), y(p.value)] as const);
  const line = xy.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`).join(" ");
  const area = `${line} L${xy.at(-1)![0].toFixed(1)} ${BOTTOM} L${xy[0][0].toFixed(1)} ${BOTTOM} Z`;
  const last = points.length - 1;
  const stroke = STROKE[tone];

  return (
    <div className="flex flex-col">
      {showRange && (
        <div className="tabular flex justify-between pt-3 text-[10.5px] leading-none text-ink-2">
          <span>
            Score {lo.toFixed(1)} to {hi.toFixed(1)}
          </span>
          <span>{caption}</span>
        </div>
      )}
      <div className="relative pt-1.5">
        <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} className="mb-1">
          {[0, 1, 2, 3, 4].map((k) => {
            const gy = BOTTOM - ((BOTTOM - TOP) * k) / 4;
            return <line key={k} x1="0" y1={gy} x2={W} y2={gy} stroke="var(--color-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />;
          })}
          {points.length > 1 && (
            <>
              <path d={area} fill={stroke} opacity="0.08" />
              <path d={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
          {tapped != null && (
            <line x1={xy[tapped][0]} y1={xy[tapped][1]} x2={xy[tapped][0]} y2={BOTTOM} stroke="var(--color-ink)" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {/* Dots and tap targets in HTML, so they stay round and 44 px wide at any card width. */}
        {xy.map(([px, py], i) => {
          const filled = i === last || i === tapped;
          const size = filled ? 10 : 7;
          return (
            <button
              key={points[i].label}
              type="button"
              onClick={() => setTapped(tapped === i ? null : i)}
              aria-label={`${points[i].label}, ${fmt(points[i].value)}`}
              aria-pressed={tapped === i}
              className="absolute top-1.5 flex w-11 -translate-x-1/2 items-start justify-center"
              style={{ left: `${(px / W) * 100}%`, height: H }}
            >
              <span
                className="absolute rounded-full border-[1.8px]"
                style={{ top: py - size / 2, width: size, height: size, borderColor: stroke, background: filled ? stroke : "var(--color-card)" }}
                aria-hidden="true"
              />
            </button>
          );
        })}
        {tapped != null && (
          <span
            role="status"
            className="tabular pointer-events-none absolute top-[13px] -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-xs leading-none whitespace-nowrap text-on-ink"
            style={{ left: `clamp(46px, ${(xy[tapped][0] / W) * 100}%, calc(100% - 46px))` }}
          >
            {points[tapped].label} · {fmt(points[tapped].value)}
          </span>
        )}
      </div>
      <div className={`flex px-1 pt-1.5 text-[11px] leading-none text-ink-2 ${points.length === 1 ? "justify-center" : "justify-between"}`}>
        {points.map((p) => (
          <span key={p.label}>{p.label}</span>
        ))}
      </div>
    </div>
  );
}

// ---------- Day by day (Stage) ----------

const DW = 300;
const DH = 150;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * `days`: Mon to Sun. A number is that day's score, null a past day with none (the line skips
 * it), undefined a day still to come (a grey dot on the floor).
 */
export function DayChart({ days, tone = "coral", label }: { days: (number | null | undefined)[]; tone?: Tone; label: string }) {
  const x = (i: number) => 10 + (280 * i) / 6;
  const y = (v: number) => TOP + ((SCORE_MAX - v) / SCORE_MAX) * (142 - TOP);
  const scored = days.map((v, i) => (typeof v === "number" ? ([x(i), y(v)] as const) : null));
  const lastIdx = scored.reduce<number>((m, p, i) => (p ? i : m), -1);
  const path = scored
    .filter((p): p is readonly [number, number] => p != null)
    .map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`)
    .join(" ");
  const stroke = STROKE[tone];
  return (
    <div className="flex flex-col">
      <svg width="100%" height={DH} viewBox={`0 0 ${DW} ${DH}`} preserveAspectRatio="none" role="img" aria-label={label} className="mb-1">
        {[2, 4, 6, 8, 10].map((v) => (
          <line key={v} x1="0" y1={y(v)} x2={DW} y2={y(v)} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />
        ))}
        {path.includes("L") && <path d={path} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="relative">
        {/* Dots in HTML so they stay round when the chart stretches. */}
        {days.map((v, i) => {
          const future = v === undefined;
          if (v === null) return null;
          const filled = i === lastIdx;
          const size = future ? 5 : filled ? 10 : 7;
          const top = future ? 142 : y(v as number);
          return (
            <span
              key={DAYS[i]}
              aria-hidden="true"
              className={`absolute -translate-x-1/2 rounded-full ${future ? "bg-off" : "border-[1.8px]"}`}
              style={{
                left: `${(x(i) / DW) * 100}%`,
                top: top - DH - 4 - size / 2,
                width: size,
                height: size,
                ...(future ? {} : { borderColor: stroke, background: filled ? stroke : "var(--color-card)" }),
              }}
            />
          );
        })}
      </div>
      <div className="flex justify-between px-1 pt-1.5 text-[11px] leading-none text-ink-2">
        {DAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
    </div>
  );
}

// ---------- The exercise's own number (Stage, #116) ----------

export type MeasurePoint = { label: string; value: number | null | undefined };

/** The y range for these values and the goal, a little wider than both, never below 0. */
function measureRange(values: number[], goal: { min?: number; max?: number }): [number, number] {
  const all = [...values, ...(goal.min != null ? [goal.min] : []), ...(goal.max != null ? [goal.max] : [])];
  if (all.length === 0) return [0, 1];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = hi > lo ? (hi - lo) * 0.2 : Math.max(1, Math.abs(hi) * 0.2);
  return [Math.max(0, lo - pad), hi + pad];
}

/**
 * `days`: the focus's 7 days. A number is that day's best take, null a past day with none (the
 * line skips it), undefined a day still to come (a grey dot on the floor). The goal is a dashed
 * line (at least, at most) or a band (words a minute), labelled at the right.
 */
export function MeasureChart({
  days,
  goal,
  label,
  tone = "coral",
}: {
  days: MeasurePoint[];
  goal: { min?: number; max?: number };
  label: string;
  tone?: Tone;
}) {
  const values = days.map((d) => d.value).filter((v): v is number => typeof v === "number");
  const [lo, hi] = measureRange(values, goal);
  const BOT = 142;
  const x = (i: number) => 10 + (280 * i) / (days.length - 1 || 1);
  const y = (v: number) => TOP + ((hi - v) / (hi - lo || 1)) * (BOT - TOP);
  const scored = days.map((d, i) => (typeof d.value === "number" ? ([x(i), y(d.value)] as const) : null));
  const lastIdx = scored.reduce<number>((m, p, i) => (p ? i : m), -1);
  const path = scored
    .filter((p): p is readonly [number, number] => p != null)
    .map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`)
    .join(" ");
  const stroke = STROKE[tone];
  const band = goal.min != null && goal.max != null;
  const goalText = band ? `Goal ${fmt(goal.min!)} to ${fmt(goal.max!)}` : goal.min != null ? `Goal ${fmt(goal.min)}+` : goal.max != null ? `Goal ${fmt(goal.max)} or less` : null;
  const goalY = goal.min != null ? y(goal.min) : goal.max != null ? y(goal.max) : null;
  return (
    <div className="flex flex-col">
      {goalText && <div className="tabular pb-1 text-right text-[10.5px] leading-none text-ink-2">{goalText}</div>}
      <svg width="100%" height={DH} viewBox={`0 0 ${DW} ${DH}`} preserveAspectRatio="none" role="img" aria-label={label} className="mb-1">
        {band && <rect x="0" y={y(goal.max!)} width={DW} height={Math.max(0, y(goal.min!) - y(goal.max!))} fill="var(--color-up)" opacity="0.08" />}
        {!band && goalY != null && (
          <line x1="0" y1={goalY} x2={DW} y2={goalY} stroke="var(--color-up)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        )}
        <line x1="0" y1={BOT} x2={DW} y2={BOT} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />
        {path.includes("L") && <path d={path} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="relative">
        {/* Dots in HTML so they stay round when the chart stretches. */}
        {days.map((d, i) => {
          const future = d.value === undefined;
          if (d.value === null) return null;
          const filled = i === lastIdx;
          const size = future ? 5 : filled ? 10 : 7;
          const top = future ? BOT : y(d.value as number);
          return (
            <span
              key={`${d.label}-${i}`}
              aria-hidden="true"
              className={`absolute -translate-x-1/2 rounded-full ${future ? "bg-off" : "border-[1.8px]"}`}
              style={{
                left: `${(x(i) / DW) * 100}%`,
                top: top - DH - 4 - size / 2,
                width: size,
                height: size,
                ...(future ? {} : { borderColor: stroke, background: filled ? stroke : "var(--color-card)" }),
              }}
            />
          );
        })}
        {lastIdx >= 0 && (
          <span
            aria-hidden="true"
            className="tabular absolute -translate-x-1/2 text-[11px] font-medium leading-none"
            style={{ left: `clamp(12px, ${(x(lastIdx) / DW) * 100}%, calc(100% - 12px))`, top: y(days[lastIdx].value as number) - DH - 22 }}
          >
            {fmt(days[lastIdx].value as number)}
          </span>
        )}
      </div>
      <div className="flex justify-between px-1 pt-1.5 text-[11px] leading-none text-ink-2">
        {days.map((d, i) => (
          <span key={`${d.label}-${i}`}>{d.label}</span>
        ))}
      </div>
    </div>
  );
}
