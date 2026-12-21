// How a score was made (design v2, Design-System.html). Measured: plain caps, no border.
// Judgement: violet outline with a bulb, for the scores an AI judged (Tonality).

export function Measured() {
  return (
    <span
      title="Calculated from your audio. The same take always gets the same number."
      className="text-[10.5px] font-medium uppercase leading-none tracking-[0.07em] text-ink-2"
    >
      Measured
    </span>
  );
}

export function Judgement() {
  return (
    <span
      title="An AI listened and judged this one. It can vary a little between takes."
      className="inline-flex items-center gap-[5px] rounded-full border border-violet px-2 py-[5px] text-[11px] font-medium uppercase leading-none tracking-[0.06em] text-violet-text"
    >
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <path d="M12 3a6 6 0 0 0-3 11.2V17h6v-2.8A6 6 0 0 0 12 3zM9 21h6" />
      </svg>
      Judgement
    </span>
  );
}

/** "Melody" in the top right of an exercise: the week's focus, coral outline (Exercise-Recording). */
export function MetricChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-coral px-[9px] py-1.5 text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-coral-text">
      {children}
    </span>
  );
}

/** Small uppercase label above a section or card ("This week's focus", "Strongest"). */
export function Eyebrow({ tone = "ink-2", nowrap = false, children }: { tone?: "ink-2" | "coral" | "up"; nowrap?: boolean; children: React.ReactNode }) {
  const color = { "ink-2": "text-ink-2", coral: "text-coral-text", up: "text-up" }[tone];
  return <p className={`text-[11px] font-medium uppercase leading-none tracking-[0.08em] ${nowrap ? "whitespace-nowrap" : ""} ${color}`}>{children}</p>;
}
