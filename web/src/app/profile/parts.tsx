import type { ReactNode } from "react";

// Shared by Profile's sections.

export type Status = "idle" | "saving" | "saved" | "failed";
export type Field = "display_name" | "five_words" | "timezone" | "reminder_time";
export type Save = (field: Field, value: string | string[] | null) => Promise<boolean>;

export function Heading({ children, status, id }: { children: ReactNode; status?: Status; id?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-3">
      <h2 id={id} className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
        {children}
      </h2>
      <SaveNote status={status} />
    </div>
  );
}

export function SaveNote({ status }: { status?: Status }) {
  return (
    <span aria-live="polite" className="text-xs leading-none">
      {status === "saving" && <span className="text-ink-2">Saving…</span>}
      {status === "saved" && <span className="text-up">Saved</span>}
      {status === "failed" && <span className="text-error">Couldn’t save. Try again.</span>}
    </span>
  );
}

// 16 px text: under that, an iPhone zooms in on a tap and stays zoomed, so the page scrolls sideways.
export const INPUT =
  "h-12 w-full min-w-0 rounded-xl border border-line-strong bg-card px-3.5 text-base outline-none placeholder:text-ink-2/70 focus:border-ink";

export function Switch({ on, label, onClick, disabled }: { on: boolean; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${on ? "bg-ink" : "bg-off"}`}
    >
      <span className={`absolute top-[3px] size-[26px] rounded-full bg-card shadow-sm transition-[left] ${on ? "left-[23px]" : "left-[3px]"}`} />
    </button>
  );
}
