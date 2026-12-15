import type { Reason } from "@/lib/scorecard/model";

// What the Tonality judge said (#23): the speaker's own words it's about, what the voice did
// there (violet serif, the judgement), and one thing to try. Violet is only for judgement, so
// the quote of what they said stays ink-2 and the "try" panel stays neutral.
export function TonalityNotes({ reasons, tryNext }: { reasons: Reason[]; tryNext: string | null }) {
  if (reasons.length === 0 && !tryNext) return null;
  return (
    <div className="flex flex-col gap-3">
      {reasons.map((r, i) => (
        <div key={i} className="flex flex-col gap-1">
          {r.quote && (
            <p className="text-[13px] leading-[1.4] text-ink-2">
              You said: <q className="italic">{r.quote}</q>
            </p>
          )}
          <p className="font-voice text-lg italic leading-[1.3] text-violet-text">{r.why}</p>
        </div>
      ))}
      {tryNext && (
        <div className="flex flex-col gap-1 rounded-xl bg-subtle p-3">
          <p className="text-xs leading-none text-ink-2">Try next time</p>
          <p className="text-sm font-medium leading-[1.35]">{tryNext}</p>
        </div>
      )}
    </div>
  );
}
