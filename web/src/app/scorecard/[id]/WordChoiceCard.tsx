import { examples, type WordChoice } from "@/lib/scorecard/words";

// Word choice (design: "Word choice card"). Dashed and labelled "Not scored" so it never reads
// as a sixth score. Tapping an overused word highlights it in the transcript (WordsSection).

export function WordChoiceCard({
  wordChoice,
  picked,
  onPick,
}: {
  wordChoice: WordChoice;
  picked: string | null;
  onPick: (word: string) => void;
}) {
  const variety = wordChoice.variety;
  const hedgesPm = wordChoice.hedges_per_min ?? 0;
  const vague = wordChoice.vague_count ?? 0;
  const overused = wordChoice.overused ?? [];

  return (
    <section aria-label="Word choice, not scored" className="flex flex-col gap-3.5 rounded-2xl border border-dashed border-line-strong p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-medium leading-[1.2]">Word choice</h2>
        <p className="text-xs leading-none text-ink-2">Not scored</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Variety" value={variety != null ? `${Math.round(variety * 100)}%` : "–"} note="of words different" />
        <Stat
          label="Hedges"
          value={`${trim(hedgesPm)} / min`}
          note={examples(wordChoice.hedges) || "none"}
        />
        <Stat label="Vague" value={String(vague)} note={examples(wordChoice.vague) || "none"} />
      </div>

      <div className="flex flex-col gap-2">
        {overused.length > 0 ? (
          <>
            <p className="text-xs leading-none text-ink-2">Overused · tap to find in transcript</p>
            <div className="flex flex-wrap gap-2">
              {overused.map((g) => {
                const on = picked === g.text;
                return (
                  <button
                    key={g.text}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onPick(g.text)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium leading-none ${
                      on ? "border-warn-line bg-warn-tint" : "border-line-strong"
                    }`}
                  >
                    {g.text}
                    <span className="tabular text-ink-2">×{g.count}</span>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <p className="text-xs leading-none text-ink-2">No word overused. Nice range.</p>
        )}
      </div>

      <p className="text-xs leading-[1.4] text-ink-2">One or two hedges is fine. Four a minute starts to sound unsure.</p>
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-xs leading-none text-ink-2">{label}</p>
      <p className="tabular font-display text-lg font-medium leading-none">{value}</p>
      <p className="text-xs leading-[1.3] text-ink-2">{note}</p>
    </div>
  );
}

function trim(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
