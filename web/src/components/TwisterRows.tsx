import type { TwisterScore } from "@/lib/exercise/twister";

/** The twister's result in two lines (#165): were the words clear, and was the speed right. */
export function TwisterRows({ score }: { score: TwisterScore }) {
  return (
    <dl className="w-full rounded-[18px] border border-line bg-card px-4">
      <Row name="Clear words" value={`${score.clear}%`} goal={`Goal: ${score.clearGoal}% or more`} good={score.clear >= score.clearGoal} />
      <Row name="Speed" value={`${score.pace}`} unit="words a minute" goal={`Goal: ${score.paceGoal} or more`} good={score.pace >= score.paceGoal} />
    </dl>
  );
}

function Row({ name, value, unit, goal, good }: { name: string; value: string; unit?: string; goal: string; good: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-line py-4 not-first:border-t">
      <div className="flex min-w-0 flex-col gap-1.5">
        <dt className="text-[15px] font-medium leading-none">{name}</dt>
        <dd className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="tabular font-display text-[34px] font-medium leading-none tracking-[-0.01em]">{value}</span>
          {unit && <span className="text-[13px] leading-none text-ink-2">{unit}</span>}
        </dd>
        <dd className="tabular text-[13px] leading-none text-ink-2">{goal}</dd>
      </div>
      <dd className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-[7px] text-[13px] font-medium leading-none ${good ? "bg-up-tint text-up" : "bg-muted"}`}>
        {good && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
        {good ? "Good" : "Not yet"}
      </dd>
    </div>
  );
}
