import { MicIcon } from "@/components/MicIcon";
import { MARK_RADIUS, MARK_SIZE } from "@/components/AppMark";
import { KeepClosed } from "@/components/stage/KeepClosed";

// Shown while a page waits for the server (the first open of the day is a cold start). Same
// mark, size and place as the iPhone launch image, so the open is one calm screen, not a cut.
// Between Stage and the Performance the curtains are closed: then they stay closed instead.
export default function Loading() {
  return (
    <KeepClosed>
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
    </KeepClosed>
  );
}
