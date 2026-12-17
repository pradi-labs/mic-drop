import Link from "next/link";
import {
  PASS_RANGE,
  RANGE_MAX,
  closestLine,
  keyNumbers,
  passed,
  type EmotionResult,
  type Profile,
  type SessionRow,
} from "@/lib/range/report";
import { scoreFailure } from "@/lib/range/model";
import { NeutralTake, RetryScore, ScoringRefresh, TakePlayer } from "./client";

// Design: Scorecard-Full, with violet for what the judge decided and "Measured" on the numbers.
const kicker = "text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2";
const primary = "flex h-[52px] w-full items-center justify-center rounded-full border border-ink bg-ink text-[15px] font-medium text-on-ink";
const ghost = "flex h-[52px] w-full items-center justify-center rounded-full border border-line-strong bg-card text-[15px] font-medium";

export function RangeReport({
  session,
  takes,
  profiles,
}: {
  session: SessionRow;
  takes: Record<string, string>; // emotion id (or "neutral") to recording id
  profiles: Record<string, Profile>;
}) {
  const date = new Date(session.created_at).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

  if (session.status === "scoring") return <ScoringRefresh sessionId={session.id} />;
  if (session.status === "failed") {
    const f = scoreFailure(session.error);
    return <Notice date={date} title={f.title} body={f.body} action={<RetryScore sessionId={session.id} />} />;
  }
  const result = session.result;
  if (session.status !== "done" || !result || session.range_score == null)
    return (
      <Notice
        date={date}
        title="This one wasn’t finished."
        body="It needs all four takes to score. Start a new trial and read it through."
        action={
          <Link href="/range" className={primary}>
            Start a new trial
          </Link>
        }
      />
    );

  const pass = passed(session.range_score);
  const closest = closestLine(result);
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      <TopBar date={date} />
      <section className="flex flex-col gap-3 pt-3 pb-5">
        <p className={kicker}>Emotion range</p>
        <div className="flex items-end justify-between gap-3">
          <p className="flex items-baseline gap-1.5" aria-label={`Range ${session.range_score} out of ${RANGE_MAX}`}>
            <span className="tabular font-display text-[56px] font-medium leading-none tracking-[-0.02em]">{session.range_score}</span>
            <span className="font-display text-xl font-medium text-ink-2">/ {RANGE_MAX}</span>
          </p>
          <Judgement />
        </div>
        {pass ? (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-up-tint px-3 py-1.5 text-[13px] font-medium text-up">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Passed
          </span>
        ) : (
          <span className="self-start rounded-full bg-muted px-3 py-1.5 text-[13px] font-medium">Not yet · goal {PASS_RANGE}</span>
        )}
        {session.distinctness != null && (
          <div className="flex flex-col gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[15px] font-medium">How different they sounded</p>
              <Bars score={session.distinctness} tone="ink" label="How different they sounded" />
            </div>
            <p className="text-[13px] leading-[1.35] text-ink-2">
              {closest ? `${closest} ` : ""}
              <span className="uppercase tracking-[0.06em]">Measured</span>
            </p>
          </div>
        )}
      </section>

      <div className="flex flex-col gap-3">
        {result.emotions.map((e) => (
          <EmotionCard key={e.id} e={e} profile={profiles[e.id]} recordingId={takes[e.id]} />
        ))}
        <NeutralTake recordingId={takes.neutral} />
      </div>

      <div className="flex flex-col gap-2.5 pt-6">
        <Link href="/range" className={primary}>
          {pass ? "Try a new trial" : "One more trial"}
        </Link>
        <Link href="/" className={ghost}>
          Back to Home
        </Link>
      </div>
    </main>
  );
}

function EmotionCard({ e, profile, recordingId }: { e: EmotionResult; profile: Profile | undefined; recordingId: string | undefined }) {
  const numbers = keyNumbers(e, profile);
  return (
    <section aria-label={`${e.label}, ${e.score} out of ${RANGE_MAX}`} className="flex flex-col gap-3 rounded-[14px] border border-line bg-card px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-medium leading-[1.2]">{e.label}</h2>
        <Bars score={e.score} tone="violet" label={e.label} />
      </div>
      <p className="font-voice text-lg italic leading-[1.3] text-violet-text">{e.reason}</p>
      {numbers.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[10.5px] font-medium uppercase leading-none tracking-[0.07em] text-ink-2">Measured vs neutral · green is on target</p>
          <ul className="flex flex-wrap gap-1.5">
            {numbers.map((n) => (
              <li
                key={n.key}
                title={`${n.name} ${n.expected} for ${e.label.toLowerCase()}`}
                className={`tabular rounded-full px-2.5 py-1 text-[13px] ${n.hit ? "bg-up-tint text-up" : "bg-muted text-ink"}`}
              >
                {n.name} {n.text}
                <span className="sr-only">
                  , {n.hit === null ? "not measured" : n.hit ? "as expected" : `it ${n.expected}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-col gap-1 rounded-xl bg-subtle p-3">
        <p className="text-xs leading-none text-ink-2">Try next time</p>
        <p className="text-sm font-medium leading-[1.35]">{e.try}</p>
      </div>
      {recordingId && <TakePlayer recordingId={recordingId} />}
    </section>
  );
}

// Five rising bars, 2 points each, an odd score half-filling the next (as on the scorecard, #67).
function Bars({ score, tone, label }: { score: number; tone: "ink" | "violet"; label: string }) {
  const on = tone === "violet" ? "bg-violet" : "bg-ink";
  const text = tone === "violet" ? "text-violet-text" : "text-ink";
  return (
    <div className="flex shrink-0 items-end gap-2" role="img" aria-label={`${label}, ${score} out of ${RANGE_MAX}`}>
      <div className="flex items-end gap-[3px]" aria-hidden="true">
        {[6, 9, 12, 15, 18].map((h, i) => {
          const fill = Math.min(1, Math.max(0, (score - i * 2) / 2));
          return (
            <span key={h} style={{ height: h }} className="relative w-1 overflow-hidden rounded-[2px] bg-off">
              {fill > 0 && <span className={`absolute inset-x-0 bottom-0 ${on}`} style={{ height: `${fill * 100}%` }} />}
            </span>
          );
        })}
      </div>
      <span className={`tabular text-[13px] font-medium leading-none ${text}`} aria-hidden="true">
        {score} / {RANGE_MAX}
      </span>
    </div>
  );
}

function Judgement() {
  return (
    <span
      title="An AI judged these from your measured voice. It can vary a little between sessions."
      className="mb-1.5 inline-flex items-center gap-[5px] rounded-full border border-violet px-2 py-[5px] text-[10.5px] font-medium uppercase leading-none tracking-[0.07em] text-violet-text"
    >
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3a6 6 0 0 0-3 11.2V17h6v-2.8A6 6 0 0 0 12 3zM9 21h6" />
      </svg>
      Judgement
    </span>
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
      <div className="min-w-11" />
    </div>
  );
}

function Notice({ date, title, body, action }: { date: string; title: string; body: string; action: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <TopBar date={date} />
      <div className="flex-1" />
      <section className="flex flex-col gap-3" role="status">
        <p className={kicker}>Emotion range</p>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">{title}</h1>
        <p className="text-[15px] leading-normal text-ink-2">{body}</p>
      </section>
      <div className="flex-1" />
      <div className="flex flex-col gap-2.5">
        {action}
        <Link href="/" className={ghost}>
          Back to Home
        </Link>
      </div>
    </main>
  );
}
