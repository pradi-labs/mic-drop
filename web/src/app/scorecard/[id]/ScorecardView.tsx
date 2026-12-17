import Link from "next/link";
import type { ReactNode } from "react";
import {
  checkBanners,
  fixFor,
  isNoisy,
  LABEL,
  METRICS,
  overall,
  reasons,
  tryNext,
  unscoredReason,
  valueParts,
  valueText,
  weakestMetric,
  WEAKEST_LINE,
  type Features,
  type Fix,
  type Metric,
  SCORE_MAX,
  type ScoreRow,
} from "@/lib/scorecard/model";
import { PitchLine } from "@/components/PitchLine";
import { durationText } from "@/lib/exercise/model";
import type { Exercise } from "@/lib/home/model";
import { pausesAfter, type Transcript, type WordChoice } from "@/lib/scorecard/words";
import { TonalityNotes } from "./TonalityNotes";
import { Votes } from "./Votes";
import { WordsSection } from "./WordsSection";

// The scorecard: overall, five metric rows in a fixed order, the weakest expanded in place,
// agree taps (#25); the pitch line, Word choice card and transcript (#26).
// Design: design/screens/Scorecard-Full, -Transcript, -Partial, -Noisy; Edge-TooShort.
export type ScorecardData = {
  recordedAt: string; // ISO
  rows: ScoreRow[];
  features: Features | null;
  previousOverall: number | null;
  readOnly?: boolean; // the dev preview: taps don't write
  pitchTrack?: (number | null)[] | null; // analyses.pitch_track
  transcript?: Transcript | null; // analyses.transcript
  // The app's exercise per metric (#58), for "Fix it". Missing (the dev preview): the Day 5 five.
  fixes?: Partial<Record<Metric, Exercise>>;
};

export function ScorecardView({ recordedAt, rows, features, previousOverall, readOnly, pitchTrack, transcript, fixes }: ScorecardData) {
  const date = new Date(recordedAt).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });

  if (features?.too_short) return <TooShort date={date} />;
  // Done, but nothing saved: takes analysed before results were saved (#22, 15 Dec).
  if (rows.length === 0) return <NoScores date={date} />;

  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const isToday = day(new Date(recordedAt)) === day(new Date());

  const byMetric = new Map(rows.map((r) => [r.metric, r]));
  const weakest = weakestMetric(rows, features);
  const total = overall(rows);
  const change = total != null && previousOverall != null ? Math.round((total - previousOverall) * 10) / 10 : null;
  const noisy = isNoisy(rows);
  const banners = checkBanners(features);
  const melody = byMetric.get("melody");
  const hasPitch = (pitchTrack?.some((v) => v != null) ?? false) && melody?.score != null;
  const pitchLabel = `Pitch line: ${valueText("melody", melody?.value ?? null) ?? "how your pitch moved"} around your usual pitch`;

  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      <TopBar date={date} />

      <div className="flex items-end justify-between gap-3 pt-3 pb-4">
        <h1 className="font-display text-[28px] font-medium leading-[1.1] tracking-[-0.01em]">{isToday ? "Today’s take" : "Your take"}</h1>
        {total != null && (
          <p className="flex items-baseline gap-1.5" aria-label={`Overall ${total} out of ${SCORE_MAX}`}>
            <span className="tabular font-display text-[22px] font-medium leading-none">{total}</span>
            <span className="text-xs text-ink-2">/ {SCORE_MAX}</span>
            {change != null && change !== 0 && (
              <span className={`text-xs font-medium ${change > 0 ? "text-up" : "text-ink-2"}`}>
                {change > 0 ? "up" : "down"} {Math.abs(change)}
              </span>
            )}
          </p>
        )}
      </div>

      {(noisy || banners.length > 0) && (
        <div className="mb-3 flex flex-col gap-2">
          {noisy && (
            <Banner title="Noisy room, scores may be off." body="Fans, traffic or chatter got in.">
              <Link href="/record" className="text-[13px] font-medium underline underline-offset-[3px]">
                Re-record
              </Link>
            </Banner>
          )}
          {banners.map((b) => (
            <Banner key={b} title={b} />
          ))}
        </div>
      )}

      <section aria-label="Scores" className="flex flex-col">
        {METRICS.map((m, i) => {
          const row = byMetric.get(m);
          const prevIsWeakest = i > 0 && METRICS[i - 1] === weakest;
          if (m === weakest && row) {
            const slot = m === "melody" && hasPitch ? <PitchLine track={pitchTrack!} tone="coral" label={pitchLabel} /> : null;
            return <WeakestCard key={m} row={row} readOnly={readOnly} slot={slot} fix={fixes?.[m]} />;
          }
          return (
            <MetricRow
              key={m}
              metric={m}
              row={row}
              readOnly={readOnly}
              hairline={i > 0 && !prevIsWeakest}
              faded={noisy && m !== "tonality"}
              fix={fixFor(m, fixes?.[m])}
              extra={m === "melody" && hasPitch ? <PitchToggle track={pitchTrack!} label={pitchLabel} /> : null}
            />
          );
        })}
      </section>

      <WordsSection
        transcript={transcript ?? null}
        wordChoice={(features?.word_choice ?? null) as WordChoice | null}
        pauseAfter={[...pausesAfter(byMetric.get("pause")?.detail)]}
      />
    </main>
  );
}

// Melody when it isn't the weakest: the pitch line behind a tap, in ink (coral is only for the
// weakest).
function PitchToggle({ track, label }: { track: (number | null)[]; label: string }) {
  return (
    <details className="group">
      <summary className="flex h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium underline underline-offset-[3px] [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">See your pitch line</span>
        <span className="hidden group-open:inline">Hide pitch line</span>
      </summary>
      <PitchLine track={track} tone="ink" label={label} />
    </details>
  );
}

function TopBar({ date }: { date: string }) {
  return (
    <div className="-mx-2.5 flex items-center justify-between gap-2">
      <Link href="/" aria-label="Back to home" className="flex size-11 items-center justify-center rounded-full">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </Link>
      <p className="text-[13px] text-ink-2">{date}</p>
      <Link href="/record" className="flex h-11 items-center px-2.5 text-[13px] text-ink-2 underline underline-offset-[3px]">
        Re-record
      </Link>
    </div>
  );
}

function Banner({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <div role="status" className="flex items-start gap-2.5 rounded-[14px] bg-warn-tint px-3.5 py-3 text-warn">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0">
        <path d="M12 3l9.5 17h-19zM12 10v4M12 17.5v.01" />
      </svg>
      <div className="flex flex-1 flex-col gap-0.5">
        <p className="text-[13px] font-medium">{title}</p>
        {body && <p className="text-[13px]">{body}</p>}
      </div>
      {children}
    </div>
  );
}

function Basis({ judgement = false }: { judgement?: boolean }) {
  if (judgement) {
    return (
      <span
        title="An AI listened and judged this one. It can vary a little between takes."
        className="inline-flex items-center gap-[5px] rounded-full border border-violet px-2 py-[5px] text-[10.5px] font-medium uppercase leading-none tracking-[0.07em] text-violet-text"
      >
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a6 6 0 0 0-3 11.2V17h6v-2.8A6 6 0 0 0 12 3zM9 21h6" />
        </svg>
        Judgement
      </span>
    );
  }
  return (
    <span
      title="Calculated from your audio. The same take always gets the same number."
      className="text-[10.5px] font-medium uppercase leading-none tracking-[0.07em] text-ink-2"
    >
      Measured
    </span>
  );
}

// Five rising bars, always with the number (design: "Score bars instead of score dots"). Out of
// 10 since #62, each bar is 2 points and an odd score half-fills the next one, so the design
// keeps its five bars (ten would be too many). They fill bottom up, 80 ms apart, when the
// scorecard appears; static under reduced motion.
export function ScoreBars({
  score,
  tone = "ink",
  label,
  outOf = false,
}: {
  score: number;
  tone?: "ink" | "coral" | "violet";
  label: string;
  outOf?: boolean;
}) {
  const on = { ink: "bg-ink", coral: "bg-coral", violet: "bg-violet" }[tone];
  const text = { ink: "text-ink", coral: "text-coral-text", violet: "text-violet-text" }[tone];
  return (
    <div className="flex items-end gap-2" role="img" aria-label={`${label}, ${score} out of ${SCORE_MAX}`}>
      <div className="flex items-end gap-[3px]" aria-hidden="true">
        {[6, 9, 12, 15, 18].map((h, i) => {
          const fill = Math.min(1, Math.max(0, (score - i * 2) / 2)); // 1, 0.5 or 0
          return (
            <span
              key={h}
              style={{ height: h, animationDelay: `calc(var(--stagger-score) * ${i})` }}
              className="score-bar relative w-1 overflow-hidden rounded-[2px] bg-off"
            >
              {fill > 0 && <span className={`absolute inset-x-0 bottom-0 ${on}`} style={{ height: `${fill * 100}%` }} />}
            </span>
          );
        })}
      </div>
      <span className={`tabular text-[13px] font-medium leading-none ${text}`} aria-hidden="true">
        {outOf ? `${score} / ${SCORE_MAX}` : score}
      </span>
    </div>
  );
}

function MetricRow({
  metric,
  row,
  readOnly,
  hairline,
  faded,
  extra,
  fix,
}: {
  metric: Metric;
  row: ScoreRow | undefined;
  readOnly?: boolean;
  hairline: boolean;
  faded: boolean;
  extra?: ReactNode;
  fix: Fix;
}) {
  const judgement = metric === "tonality";
  const scored = row?.score != null;
  const value = row ? valueText(metric, row.value) : null;
  // The row keeps it short: the first reason and the thing to try. The weakest card shows both.
  const notes = judgement && scored && row ? reasons(row.detail).slice(0, 1) : [];
  const tip = judgement && scored && row ? tryNext(row.detail) : null;

  return (
    <div className={`flex flex-col gap-2 pt-3.5 pb-1 ${hairline ? "border-t border-line" : ""} ${faded && scored ? "opacity-55" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-base font-medium leading-[1.2]">{LABEL[metric]}</h2>
            {judgement && <Basis judgement />}
          </div>
          {!judgement && (
            <p className="tabular text-[13px] leading-[1.3] text-ink-2">
              {scored && value ? (
                <>
                  {value} · <Basis />
                </>
              ) : (
                unscoredReason(row)
              )}
            </p>
          )}
          {judgement && !scored && <p className="text-[13px] leading-[1.3] text-ink-2">{unscoredReason(row)}</p>}
        </div>
        {scored ? (
          <ScoreBars score={row.score as number} tone={judgement ? "violet" : "ink"} label={LABEL[metric]} />
        ) : (
          <span className="shrink-0 text-[13px] text-ink-2">No score</span>
        )}
      </div>
      <TonalityNotes reasons={notes} tryNext={tip} />
      {extra}
      <ExerciseToggle fix={fix} metric={metric} />
      {scored && row && <Votes scoreId={row.id} metricLabel={LABEL[metric]} initial={row.user_agrees} readOnly={readOnly} />}
      {!scored && <div className="h-2" />}
    </div>
  );
}

// Every metric's exercise, behind a tap (#70). Only the weakest gets the highlighted "Fix it"
// card; the rest stay in ink, so the one to work on still stands out.
function ExerciseToggle({ fix, metric }: { fix: Fix; metric: Metric }) {
  return (
    <details className="group">
      <summary
        aria-label={`${LABEL[metric]} exercise: ${fix.name}, ${durationText(fix.seconds)}`}
        className="flex h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-[13px] text-ink-2 [&::-webkit-details-marker]:hidden"
      >
        <span>
          Exercise: <span className="font-medium text-ink">{fix.name}</span>, {durationText(fix.seconds)}
        </span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform group-open:rotate-180">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="flex flex-col gap-3 rounded-xl bg-subtle p-3">
        {fix.instruction && <p className="text-sm leading-[1.4]">{fix.instruction}</p>}
        <Link
          href={`/exercise/${fix.id}`}
          className="flex h-11 w-full items-center justify-center rounded-full border border-line-strong bg-card text-sm font-medium"
        >
          Start {fix.name}
        </Link>
      </div>
    </details>
  );
}

function WeakestCard({
  row,
  readOnly,
  slot,
  fix: offered,
}: {
  row: ScoreRow;
  readOnly?: boolean;
  slot?: ReactNode;
  fix?: Exercise;
}) {
  const m = row.metric;
  const parts = valueParts(m, row.value);
  const notes = m === "tonality" ? reasons(row.detail).slice(0, 2) : [];
  const tip = m === "tonality" ? tryNext(row.detail) : null;
  const fix = fixFor(m, offered);
  return (
    <section
      aria-label={`${LABEL[m]}, your weakest`}
      className="-mx-1 my-1 flex flex-col gap-3 rounded-2xl border border-coral bg-card p-[18px]"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-coral-text">Weakest</p>
          <h2 className="font-display text-xl font-medium leading-[1.1]">{LABEL[m]}</h2>
        </div>
        <ScoreBars score={row.score as number} tone="coral" label={LABEL[m]} outOf />
      </div>
      {parts ? (
        <p className="flex flex-wrap items-baseline gap-2">
          <span className="tabular font-display text-[40px] font-medium leading-none tracking-[-0.02em]">{parts.number}</span>
          <span className="text-sm leading-[1.3] text-ink-2">
            {parts.unit} · <Basis />
          </span>
        </p>
      ) : (
        m === "tonality" && (
          <div className="flex flex-col items-start gap-2">
            <Basis judgement />
            <TonalityNotes reasons={notes} tryNext={tip} />
          </div>
        )
      )}
      {slot}
      <p className="font-voice text-xl italic leading-[1.2]">{WEAKEST_LINE[m]}</p>
      <Link
        href={`/exercise/${fix.id}`}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full border border-ink bg-ink px-[22px] text-[15px] font-medium text-on-ink"
      >
        Fix it: {fix.name}, {durationText(fix.seconds)}
      </Link>
      <Votes scoreId={row.id} metricLabel={LABEL[m]} initial={row.user_agrees} readOnly={readOnly} />
    </section>
  );
}

function NoScores({ date }: { date: string }) {
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <TopBar date={date} />
      <div className="flex flex-1 flex-col justify-center gap-4">
        <p className="font-voice text-[30px] italic leading-[1.15]">No scorecard for this one.</p>
        <p className="text-[15px] leading-normal text-ink-2">
          This take was analysed before scorecards were saved, so there are no scores to show. Record a new one to get your
          full scorecard.
        </p>
        <Link href="/record" className="mt-2 flex h-[52px] items-center justify-center rounded-full bg-ink text-[15px] font-medium text-on-ink">
          Record a new take
        </Link>
      </div>
    </main>
  );
}

function TooShort({ date }: { date: string }) {
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <TopBar date={date} />
      <div className="flex flex-1 flex-col justify-center gap-4">
        <p className="font-voice text-[30px] italic leading-[1.15]">Warm-up done. Now the real thing.</p>
        <p className="text-[15px] leading-normal text-ink-2">
          Talk for at least 30 seconds so there’s enough to score. A minute or two is ideal.
        </p>
        <Link href="/record" className="mt-2 flex h-[52px] items-center justify-center rounded-full bg-ink text-[15px] font-medium text-on-ink">
          Record again
        </Link>
      </div>
    </main>
  );
}
