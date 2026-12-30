import { MicIcon } from "@/components/MicIcon";
import { MARK_RADIUS, MARK_SIZE } from "@/components/AppMark";

/** The logo, breathing, over the whole screen: a page waiting for the server, before we know which one it is. */
export function LogoScreen() {
  return (
    <div role="status" aria-label="Loading" className="fixed inset-0 flex items-center justify-center bg-paper">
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
