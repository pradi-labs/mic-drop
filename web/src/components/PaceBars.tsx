import type { PaceRow } from "@/lib/exercise/rush";

// Rush and Land (#134): one bar per story card, longer is faster. Slow cards are solid ink and
// say so, so the contrast shows without relying on colour.
export function PaceBars({ rows, note }: { rows: PaceRow[]; note?: string | null }) {
  const top = Math.max(1, ...rows.map((r) => r.wpm ?? 0));
  return (
    <div className="flex flex-col gap-2.5">
      {note && <p className="pb-2 text-[13px] leading-[1.4] text-ink-2">{note}</p>}
      <div className="flex justify-between text-xs leading-none text-ink-2">
        <span>Your eight cards</span>
        <span>Words a minute</span>
      </div>
      <ul className="flex flex-col gap-3">
        {rows.map((r, i) => (
          <li key={i} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-[13px] leading-[1.2]">
              <span className={r.speed === "slow" ? "font-medium" : "text-ink-2"}>
                {r.name}
                <span className="text-ink-2"> · {r.speed}</span>
              </span>
              <span className={`tabular ${r.speed === "slow" ? "font-medium" : "text-ink-2"}`}>{r.wpm ?? "Not enough words"}</span>
            </div>
            <div className="h-1.5 rounded-full bg-off" aria-hidden="true">
              {r.wpm != null && (
                <div className={`h-full rounded-full ${r.speed === "slow" ? "bg-ink" : "bg-ink-2/45"}`} style={{ width: `${(r.wpm / top) * 100}%` }} />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
