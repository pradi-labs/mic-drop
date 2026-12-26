import { ClapperIcon } from "@/components/ClapperIcon";
import { addDays } from "@/lib/home/model";
import { monday } from "@/lib/stage/model";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * The streak (design v2: it lives on Profile only): days in a row with an exercise passed, and this
 * week day by day. A clapperboard on each day practised, a dotted circle on the rest. `practised`:
 * the days with a pass, YYYY-MM-DD; days outside this week are ignored.
 */
export function StreakCard({ current, longest, today, practised }: { current: number; longest: number; today: string; practised: string[] }) {
  const first = monday(today);
  return (
    <section aria-label="Streak" className="mb-5 flex flex-col gap-4 rounded-2xl border border-line bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="tabular font-display text-[22px] font-medium leading-none tracking-[-0.01em]">{current}-day streak</p>
        <p className="tabular text-[13px] leading-none text-ink-2">Longest {longest}</p>
      </div>
      <ol className="grid grid-cols-7">
        {DAYS.map((name, i) => {
          const day = addDays(first, i);
          const done = practised.includes(day);
          const now = day === today;
          return (
            <li key={name} aria-current={now ? "date" : undefined} className="flex flex-col items-center gap-2">
              <span aria-hidden="true" className={`text-[11px] leading-none ${now ? "font-semibold text-ink" : "text-ink-2"}`}>
                {name[0]}
              </span>
              <span className="flex size-8 items-center justify-center">
                {done ? <ClapperIcon size={30} /> : <span className={`size-7 rounded-full border-2 border-dotted ${now ? "border-ink" : "border-line-strong"}`} />}
              </span>
              <span className="sr-only">{`${name}: ${done ? "practised" : day > today ? "still to come" : now ? "not yet" : "missed"}`}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
