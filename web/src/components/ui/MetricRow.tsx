import type { ReactNode } from "react";
import { Judgement, Measured } from "./Badge";
import { ScoreBars } from "./ScoreBars";

// One metric on the Scorecard (design v2, Scorecard-Full): name, the plain value with how it was
// scored, and the score bars on the right. `children` holds what sits under it: the "A 10 looks
// like" panel, Tonality's notes, the thumbs. Hairline on top, except the first row.

export function MetricRow({
  name,
  value,
  judgement = false,
  score,
  hairline = true,
  faded = false,
  children,
}: {
  name: string;
  value?: ReactNode; // "158 words/min"; Tonality has none
  judgement?: boolean;
  score: number | null; // null: not scored, says why in `value`
  hairline?: boolean;
  faded?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-3 pt-3.5 pb-1.5 ${hairline ? "border-t border-line" : ""} ${faded ? "opacity-55" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-base font-medium leading-[1.2]">{name}</h2>
            {judgement && <Judgement />}
          </div>
          {value != null && (
            <p className="tabular text-[13px] leading-[1.3] text-ink-2">
              {value}
              {!judgement && score != null && (
                <>
                  {" · "}
                  <Measured />
                </>
              )}
            </p>
          )}
        </div>
        {score != null ? (
          <ScoreBars score={score} tone={judgement ? "violet" : "ink"} label={name} />
        ) : (
          <span className="shrink-0 text-[13px] text-ink-2">No score</span>
        )}
      </div>
      {children}
    </div>
  );
}

/** The inset panel under an open row: two facts side by side ("A 10 looks like", "Key moment"). */
export function RowFacts({ facts }: { facts: { label: string; value: ReactNode }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 rounded-xl bg-subtle p-3">
      {facts.map((f) => (
        <div key={f.label} className="flex flex-col gap-1">
          <span className="text-xs leading-none text-ink-2">{f.label}</span>
          <span className="text-sm font-medium leading-[1.3]">{f.value}</span>
        </div>
      ))}
    </div>
  );
}
