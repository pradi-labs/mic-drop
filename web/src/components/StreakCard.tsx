import { ClapperIcon } from "@/components/ClapperIcon";
import { addDays } from "@/lib/home/model";

/** How far back the days go. The count and the longest streak have no limit. */
export const STREAK_HISTORY_DAYS = 90;
const SHOWN = 7; // days that fill the card

type Day = { date: string; state: "done" | "today" | "missed" | "ahead"; joined: boolean };

/**
 * Newest first: today back to the first day practised, so a Monday never starts an empty week.
 * Someone new has fewer than seven days, so the days to come fill the rest: the days before they
 * began were never missed. `joined`: the streak runs on from the day before.
 */
function streakDays(today: string, practised: string[]): Day[] {
  const done = new Set(practised.filter((d) => d <= today));
  const oldest = addDays(today, 1 - STREAK_HISTORY_DAYS);
  const first = [...done].filter((d) => d >= oldest).sort()[0] ?? today;
  const days: Day[] = [];
  for (let date = today; date >= first; date = addDays(date, -1)) {
    const state = done.has(date) ? "done" : date === today ? "today" : "missed";
    days.push({ date, state, joined: state !== "missed" && date > first && done.has(addDays(date, -1)) });
  }
  for (let n = 1; days.length < SHOWN; n++) days.unshift({ date: addDays(today, n), state: "ahead", joined: false });
  return days;
}

const format = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });

function nextLine(current: number, longest: number, doneToday: boolean): string {
  if (doneToday) return "Done for today. See you tomorrow.";
  if (current > 0) return `Practise today to make it ${current + 1}.`;
  return longest > 0 ? "Practise today to start a new streak." : "Practise today to start your streak.";
}

/**
 * The streak (design v2: it lives on Profile only): days in a row with an exercise passed, and the
 * days themselves in one line that ends today and scrolls back. `practised`: the days with a pass,
 * YYYY-MM-DD.
 */
export function StreakCard({ current, longest, today, practised }: { current: number; longest: number; today: string; practised: string[] }) {
  const days = streakDays(today, practised);
  const scrolls = days.length > SHOWN;
  return (
    <section aria-label="Streak" className="mb-5 flex flex-col gap-4 rounded-2xl border border-line bg-card py-4">
      <div className="flex flex-col gap-2 px-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="tabular font-display text-[22px] font-medium leading-none tracking-[-0.01em]">{current}-day streak</p>
          <p className="tabular text-[13px] leading-none text-ink-2">Longest {longest}</p>
        </div>
        <p className="text-[13px] leading-[1.35] text-ink-2">{nextLine(current, longest, practised.includes(today))}</p>
      </div>
      {/* Newest first and laid out from the right, so it opens on today without any script. Half a
          day shows at the left edge when there's more to scroll to. */}
      <ol
        aria-label="Days, newest first"
        tabIndex={scrolls ? 0 : undefined}
        className={`isolate flex flex-row-reverse overflow-x-auto overscroll-x-contain px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${scrolls ? "[mask-image:linear-gradient(90deg,transparent,#000_36px)]" : ""}`}
      >
        {days.map(({ date, state, joined }) => {
          const now = date === today;
          return (
            <li key={date} aria-current={now ? "date" : undefined} className={`relative flex shrink-0 flex-col items-center gap-2 ${scrolls ? "basis-[15.4%]" : "basis-[14.2857%]"}`}>
              <span aria-hidden="true" className={`text-[11px] leading-none ${now ? "font-semibold text-ink" : "text-ink-2"}`}>
                {now ? "Today" : format(date, { weekday: "narrow" })}
              </span>
              <span className="flex h-8 w-full items-center justify-center">
                {/* From the middle of the day before to the middle of this one. */}
                {joined && (
                  <span
                    aria-hidden="true"
                    className={`absolute right-1/2 -z-10 w-full ${state === "done" ? "h-1.5 bg-spotlight" : "border-t-2 border-dashed border-ink-2"}`}
                  />
                )}
                {state === "done" ? (
                  <ClapperIcon size={30} />
                ) : state === "missed" ? (
                  <span className="size-1.5 rounded-full bg-line-strong" />
                ) : (
                  <span className={`size-7 rounded-full border-2 border-dotted bg-card ${now ? "border-ink" : "border-line-strong"}`} />
                )}
              </span>
              <span aria-hidden="true" className={`tabular text-[11px] leading-none ${now ? "font-semibold text-ink" : "text-ink-2"}`}>
                {date.endsWith("-01") ? format(date, { day: "numeric", month: "short" }) : Number(date.slice(8))}
              </span>
              <span className="sr-only">{`${format(date, { weekday: "long", day: "numeric", month: "long" })}: ${{ done: "practised", today: "not yet", missed: "no practice", ahead: "still to come" }[state]}`}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
