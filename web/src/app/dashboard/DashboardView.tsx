import Link from "next/link";
import { Eyebrow, Judgement } from "@/components/ui/Badge";
import { Banner } from "@/components/ui/Banner";
import { ButtonLink } from "@/components/ui/Button";
import { WeeklyChart, type Tone } from "@/components/ui/LineChart";
import {
  changeText,
  FOCUS_LINE,
  type MetricCard,
  type Ordered,
  type OverallWeek,
  overallLine,
  sinceText,
  STRONG_LINE,
} from "@/lib/dashboard/weekly";
import type { RangeSession } from "@/lib/range/history";
import { LABEL, type Metric, SCORE_MAX, valueText } from "@/lib/scorecard/model";

// Dashboard (design v2: Dash-Full, Dash-Early, Dash-Tapped): Strongest, the focus, the rest low
// to high, then Overall. Once a Performance is in (#96), each card is the latest Performance's
// score and its graph one point a Performance ("up 0.8 since last week"). Before that, each card
// is the metric's weekly average over the last 4 weeks. Every graph is on the full 0 to 10 scale
// (#118); tap a point for its score.

export type DashboardData = {
  summary: string; // "4 weeks · 23 takes · 3 performances"
  performances: number; // in the last 4 weeks; 0: weekly averages, as before #96
  firstPerformance: boolean; // the only one so far, not only in these 4 weeks
  focusLabel: string; // the coral card's eyebrow: "Weakest · this week’s focus"
  otherFocus: Metric | null; // the focus when it isn't the coral card (#144): its own card says so
  early: boolean; // fewer than 2 weeks: one dot each and a note
  ordered: Ordered;
  overall: OverallWeek[];
  tonalityQuote: string | null; // the newest Tonality reason, quoted
  // Emotion range (#70): scored sessions in the same 4 weeks, newest first. Hidden when none.
  rangeSessions?: RangeSession[];
};

export function DashboardView({ data }: { data: DashboardData | null }) {
  if (!data || !data.ordered.focus) return <Empty />;
  const { ordered, early } = data;
  const byPerf = data.performances > 0;
  const card = (c: MetricCard, kind: Kind) => (
    <Card key={c.metric} card={c} kind={kind} early={early} byPerf={byPerf} first={data.firstPerformance} focusLabel={data.focusLabel} isFocus={c.metric === data.otherFocus} quote={data.tonalityQuote} />
  );
  return (
    <>
      <p className="-mt-2.5 pb-[18px] text-[13px] leading-[1.3] text-ink-2">{data.summary}</p>
      <div className="flex flex-col gap-3">
        {early && (
          <Banner tone="info">
            <p className="text-sm leading-[1.4]">Weekly graphs start filling in after your second week. One dot each for now.</p>
          </Banner>
        )}
        {data.firstPerformance && (
          <Banner tone="info">
            <p className="text-sm leading-[1.4]">Your first performance is in. Next week’s shows how far you’ve come.</p>
          </Banner>
        )}
        {ordered.strongest && card(ordered.strongest, "strongest")}
        {card(ordered.focus!, ordered.focusIsWeakest ? "weakest" : "focus")}
        {ordered.rest.length > 0 && (
          <h2 className="px-0.5 pt-2 font-display text-[17px] font-medium leading-[1.2]">
            {early ? (
              <>
                The rest <span className="font-sans text-xs font-normal text-ink-2">· low to high</span>
              </>
            ) : (
              <span className="flex items-baseline justify-between">
                The rest <span className="font-sans text-xs font-normal text-ink-2">Low to high</span>
              </span>
            )}
          </h2>
        )}
        {ordered.rest.map((c) => card(c, "rest"))}
        {!early && <Overall weeks={data.overall} byPerf={byPerf} />}
        {data.rangeSessions && data.rangeSessions.length > 0 && <EmotionRange sessions={data.rangeSessions} />}
      </div>
    </>
  );
}

type Kind = "strongest" | "weakest" | "focus" | "rest";
const fmt = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

function Card({
  card,
  kind,
  early,
  byPerf,
  first,
  focusLabel,
  isFocus,
  quote,
}: {
  card: MetricCard;
  kind: Kind;
  early: boolean;
  byPerf: boolean; // built from Performances (#96)
  first: boolean; // the first Performance ever
  focusLabel: string;
  isFocus: boolean; // the focus, on a card that isn't the coral one
  quote: string | null;
}) {
  const { metric } = card;
  const big = kind !== "rest";
  const focused = kind === "weakest" || kind === "focus";
  const judged = metric === "tonality";
  const tone: Tone = focused ? "coral" : judged ? "violet" : "ink";
  const notScored = card.current == null; // the latest Performance couldn't score it
  const value = notScored ? "Your latest performance couldn’t be scored on this." : judged ? (quote ? `“${quote}”` : null) : valueText(metric, card.latestValue);
  const change = byPerf ? sinceText(card.change, card.since) : changeText(card.change, card.points.length);
  const line = kind === "strongest" ? STRONG_LINE[metric] : focused ? FOCUS_LINE[metric] : null;
  const said = card.points.map((p) => `${p.label} ${fmt(p.value)}`).join(", ");
  return (
    <section
      aria-label={`${LABEL[metric]}, ${notScored ? "not scored" : `${fmt(card.current!)} out of ${SCORE_MAX}`}`}
      className={`rounded-2xl border bg-card p-4 ${focused ? "border-coral" : "border-line"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          {kind === "strongest" && <Eyebrow tone="up">Strongest</Eyebrow>}
          {isFocus && (
            <Eyebrow tone="coral" nowrap>
              This week’s focus
            </Eyebrow>
          )}
          {/* One line on narrow phones: it runs into the free space beside the number. */}
          {focused && (
            <Eyebrow tone="coral" nowrap>
              {focusLabel}
            </Eyebrow>
          )}
          <div className="flex items-center gap-2">
            <h2 className={`font-display font-medium leading-[1.1] ${big ? "text-xl" : "text-[17px]"}`}>{LABEL[metric]}</h2>
            {kind === "strongest" && <Star />}
            {judged && <Judgement />}
          </div>
          {value && (
            <p className="tabular text-[13px] leading-[1.3] text-ink-2">
              {value}
              {metric === "rate" && kind === "strongest" && !byPerf ? " average" : ""}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {notScored ? (
            <span className="font-display text-[15px] font-medium leading-[22px] text-ink-2">Not scored</span>
          ) : (
            <span
              className={`tabular font-display font-medium leading-none ${big ? "text-[28px]" : "text-[22px]"} ${
                focused ? "text-coral-text" : judged ? "text-violet-text" : ""
              }`}
            >
              {fmt(card.current!)}
            </span>
          )}
          <span className="text-[11px] leading-none text-ink-2">
            {byPerf ? (first ? "your performance" : "latest performance") : card.currentIsThisWeek ? "avg this week" : "avg last week"}
          </span>
        </div>
      </div>
      <WeeklyChart
        points={card.points}
        tone={tone}
        compact={!big}
        fillLast={!notScored}
        label={`${LABEL[metric]} ${byPerf ? "by performance" : "weekly average"}: ${said}`}
      />
      {!early && (line || change) && (
        <div className="flex items-baseline justify-between gap-3 pt-3">
          <p className="font-voice text-[17px] italic leading-[1.25]">{line}</p>
          {change && (
            <span className={`tabular text-xs font-medium leading-none whitespace-nowrap ${card.change! < 0 ? "text-ink-2" : "text-up"}`}>{change}</span>
          )}
        </div>
      )}
      {focused && (
        <div className="pt-3.5">
          <ButtonLink href={`/green-room#${metric}`}>Practise in the Green Room</ButtonLink>
        </div>
      )}
    </section>
  );
}

const BAR_MAX = 109; // px for a 10 (Dash-Full: a 3.2 out of 5 is 70 px)

// Weekly: a bar a week (from the second week), that week's Performance under it. By Performance
// (#96): a bar a Performance from the first one, each opening its scorecard.
function Overall({ weeks, byPerf }: { weeks: OverallWeek[]; byPerf: boolean }) {
  const shown = weeks.filter((w) => w.value != null);
  if (shown.length < (byPerf ? 1 : 2)) return null;
  const last = shown.at(-1)!;
  const prev = shown.at(-2);
  const change = prev ? Math.round((last.value! - prev.value!) * 10) / 10 : 0;
  const line = overallLine(weeks);
  return (
    <section aria-label="Overall" className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1.5">
          <Eyebrow>Overall</Eyebrow>
          <h2 className="font-display text-xl font-medium leading-[1.1]">{byPerf ? "All five, each performance" : "All five, week by week"}</h2>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className="tabular font-display text-[28px] font-medium leading-none">{fmt(last.value!)}</span>
          {change !== 0 && (
            <span className={`text-xs font-medium leading-none ${change > 0 ? "text-up" : "text-ink-2"}`}>
              {change > 0 ? "up" : "down"} {Math.abs(change)}
            </span>
          )}
        </div>
      </div>
      <div role="img" aria-label={`Overall score by ${byPerf ? "performance" : "week"}: ${shown.map((w) => fmt(w.value!)).join(", ")}`} className="flex h-[150px] items-end gap-3.5 pt-[18px]">
        {weeks.map((w) => {
          const newest = w === last;
          return (
            <div key={w.label} className="flex flex-1 flex-col items-center gap-1.5">
              {w.value != null && <span className={`tabular text-xs font-medium leading-none ${newest ? "" : "text-ink-2"}`}>{fmt(w.value)}</span>}
              <div
                className={`w-full max-w-11 rounded-t-lg rounded-b-[3px] ${newest ? "bg-ink" : "bg-off"}`}
                style={{ height: w.value != null ? Math.round((w.value / SCORE_MAX) * BAR_MAX) : 0 }}
              />
              <span className="text-[11px] leading-none text-ink-2">{w.label}</span>
            </div>
          );
        })}
      </div>
      {/* That week's Performance: tap it to open its scorecard. */}
      <div className="flex gap-3.5 pt-1">
        {weeks.map((w) => (
          <span key={w.label} className="flex flex-1 justify-center">
            {w.perf ? (
              <Link
                href={`/scorecard/${w.perf.id}`}
                aria-label={`${byPerf ? w.label : `Week of ${w.label}`} performance, ${fmt(w.perf.overall)}. Open its scorecard`}
                className="tabular flex min-h-11 items-center px-1 text-center text-[10.5px] leading-[1.2] text-ink-2 underline decoration-line-strong underline-offset-2"
              >
                {byPerf ? "Scorecard" : `Perf ${fmt(w.perf.overall)}`}
              </Link>
            ) : (
              <span className="min-h-11" />
            )}
          </span>
        ))}
      </div>
      {line && <p className="pt-1 font-voice text-[17px] italic leading-[1.25]">{line}</p>}
    </section>
  );
}

// Emotion range sessions (#70, Adi's T5 exercise): each with its 3 emotions and its Range score,
// ticked when it passed, opening its report.
function EmotionRange({ sessions }: { sessions: RangeSession[] }) {
  const latest = sessions[0];
  return (
    <section aria-label="Emotion range" className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-start justify-between pb-2">
        <div className="flex flex-col gap-1.5">
          <Eyebrow>Emotion range</Eyebrow>
          <h2 className="font-display text-xl font-medium leading-[1.1]">Your range sessions</h2>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className="tabular font-display text-[28px] font-medium leading-none">{latest.score}</span>
          <span className="text-[11px] leading-none text-ink-2">latest</span>
        </div>
      </div>
      {sessions.map((s) => (
        <Link key={s.id} href={`/range/${s.id}`} className="flex min-h-11 items-center gap-3 border-t border-line py-3">
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-medium leading-[1.3]">{dayLabel(s.date)}</span>
            {s.emotions.length > 0 && <span className="truncate text-[13px] leading-[1.3] text-ink-2">{s.emotions.join(" · ")}</span>}
          </span>
          <span className={`tabular flex shrink-0 items-center gap-1 text-sm font-medium ${s.passed ? "text-up" : ""}`}>
            {s.passed && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            )}
            {s.score}
            <span className="text-xs font-normal text-ink-2">/ {SCORE_MAX}</span>
            {s.passed && <span className="sr-only">, passed</span>}
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-ink-2">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </Link>
      ))}
    </section>
  );
}

/** "Wed 16 Dec" */
function dayLabel(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function Empty() {
  return (
    <section className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-center gap-3">
        <p className="font-voice text-[28px] italic leading-[1.2]">Your progress starts with one take.</p>
        <p className="text-[15px] leading-normal text-ink-2">Do today’s exercise on Stage. Each metric’s weekly scores show up here.</p>
      </div>
      <ButtonLink href="/" variant="ghost">
        Go to Stage
      </ButtonLink>
    </section>
  );
}

function Star() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="var(--color-spotlight)" stroke="#B88A00" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" />
    </svg>
  );
}

