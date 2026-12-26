import { ClapIcon } from "@/components/ClapIcon";

// The streak (design v2: it lives on Profile only). Days in a row with today's exercise passed.
export function StreakCard({ current, longest }: { current: number; longest: number }) {
  return (
    <section aria-label="Streak" className="mb-5 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-card p-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs leading-none text-ink-2">Current streak</span>
        <span className="flex items-center gap-2">
          <ClapIcon size={26} off={current === 0} />
          <span className="tabular font-display text-[26px] font-medium leading-none">
            {current} <span className="font-sans text-[13px] font-normal text-ink-2">{current === 1 ? "day" : "days"}</span>
          </span>
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs leading-none text-ink-2">Longest streak</span>
        <span className="tabular font-display text-[26px] font-medium leading-none">
          {longest} <span className="font-sans text-[13px] font-normal text-ink-2">{longest === 1 ? "day" : "days"}</span>
        </span>
      </div>
    </section>
  );
}
