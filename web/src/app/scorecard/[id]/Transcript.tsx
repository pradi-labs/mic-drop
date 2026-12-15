import { segments, type Mark, type Transcript as TranscriptData, type WordChoice } from "@/lib/scorecard/words";

// Transcript behind a button (design: Scorecard-Transcript). Fillers coral with a Beta tag,
// hedges and vague words violet, a tapped overused word yellow, pauses as small grey pills.
// The open/closed state and the tapped word live in WordsSection, which the Word choice card
// shares.

const MARK_CLASS: Record<Exclude<Mark, null>, string> = {
  filler: "bg-coral-tint text-coral-text",
  hedge: "bg-violet-tint text-violet-text",
  picked: "bg-warn-tint text-ink shadow-[inset_0_-2px_0_var(--color-warn-line)]",
};

export function Transcript({
  transcript,
  wordChoice,
  pauseAfter,
  picked,
  open,
  onToggle,
  summary,
}: {
  transcript: TranscriptData;
  wordChoice: WordChoice | null;
  pauseAfter: Set<number>;
  picked: string | null;
  open: boolean;
  onToggle: () => void;
  summary: string;
}) {
  return (
    <section aria-label="Transcript" className="flex flex-col gap-3.5 border-y border-line py-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="transcript-body"
        onClick={onToggle}
        className="flex w-full items-center justify-between text-[15px] font-medium leading-none"
      >
        <span>
          Transcript {!open && summary && <span className="font-normal text-ink-2">· {summary}</span>}
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`text-ink-2 transition-transform duration-(--dur) ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div id="transcript-body" className="flex flex-col gap-3.5">
          <Legend />
          <p className="text-[15px] leading-[1.75]">
            {segments(transcript, wordChoice, pauseAfter, picked).map((s, i) =>
              s.type === "pause" ? (
                <span key={i} role="img" aria-label="pause" className="mx-0.5 inline-block h-1.5 w-[22px] rounded-[3px] bg-off align-middle" />
              ) : s.mark ? (
                <mark key={i} className={`rounded px-[3px] ${MARK_CLASS[s.mark]}`}>
                  {s.text}
                </mark>
              ) : (
                <span key={i}>{s.text}</span>
              ),
            )}
          </p>
        </div>
      )}
    </section>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-3.5 text-xs leading-none text-ink-2">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-[3px] border border-coral bg-coral-tint" />
        Fillers
        <span
          title="Filler detection misses some ums and likes. We're tuning it."
          className="rounded-full border border-line-strong px-[5px] py-0.5 text-[10px] uppercase tracking-[0.06em]"
        >
          Beta
        </span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-[3px] border border-violet bg-violet-tint" />
        Hedges, vague words
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-[5px] w-[18px] rounded-[3px] bg-off" />
        Pause
      </span>
    </div>
  );
}
