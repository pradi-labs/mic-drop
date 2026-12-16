import { MicIcon } from "@/components/MicIcon";
import { MARK_RADIUS, MARK_SIZE } from "@/components/AppMark";

// Shown while a page waits for the server (the first open of the day is a cold start). Same
// mark, size and place as the iPhone launch image, so the open is one calm screen, not a cut.
export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="fixed inset-0 flex items-center justify-center bg-paper"
    >
      <div
        className="flex items-center justify-center bg-spotlight motion-safe:animate-[breathe_1.6s_ease-in-out_infinite]"
        style={{
          width: MARK_SIZE,
          height: MARK_SIZE,
          borderRadius: MARK_RADIUS,
        }}
      >
        <MicIcon size={MARK_SIZE * 0.55} color="var(--color-ink)" />
      </div>
    </div>
  );
}
