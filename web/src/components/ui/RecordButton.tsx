import Link from "next/link";
import { MicIcon } from "@/components/MicIcon";

// The record button (design v2): the only yellow control. Idle shows the mic, recording a
// rounded stop square inside a soft ring that pulses (the one looping animation, off under
// reduced motion), processing a spinner. 88 px on record screens, 76 px on the Performance.

export type RecordState = "idle" | "recording" | "disabled" | "processing";

export function RecordButton({
  state,
  onClick,
  size = 88,
  label,
}: {
  state: RecordState;
  onClick?: () => void;
  size?: 88 | 80 | 76;
  label?: string;
}) {
  const recording = state === "recording";
  const processing = state === "processing";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state === "disabled" || processing}
      aria-label={label ?? (recording ? "Stop recording" : processing ? "Working on it" : "Start recording")}
      aria-busy={processing || undefined}
      style={{ width: size, height: size }}
      className={`flex shrink-0 items-center justify-center rounded-full bg-spotlight ${
        state === "disabled" ? "opacity-50" : ""
      } ${recording ? "shadow-[0_0_0_10px_rgba(255,200,61,0.28)] motion-safe:animate-[record-pulse_1.6s_ease-out_infinite]" : ""}`}
    >
      {recording ? (
        <span className="size-[26px] rounded-md bg-ink" aria-hidden="true" />
      ) : processing ? (
        <span className="size-7 rounded-full border-[3px] border-ink/25 border-t-ink motion-safe:animate-spin" aria-hidden="true" />
      ) : (
        <MicIcon size={30} />
      )}
    </button>
  );
}

/** The 72 px yellow mic on Stage's focus card, with "Start" under it. It opens the exercise. */
export function MicLink({ href, label }: { href: string; label: string }) {
  return (
    <span className="flex shrink-0 flex-col items-center gap-1.5">
      <Link href={href} aria-label={label} className="flex size-[72px] items-center justify-center rounded-full bg-spotlight">
        <MicIcon size={28} />
      </Link>
      <span className="text-[11px] font-medium leading-none" aria-hidden="true">
        Start
      </span>
    </span>
  );
}
