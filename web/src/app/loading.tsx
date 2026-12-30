import { LogoScreen } from "@/components/LogoScreen";
import { KeepClosed } from "@/components/stage/KeepClosed";

// Shown while a page waits for the server (the first open of the day is a cold start). Same
// mark, size and place as the iPhone launch image, so the open is one calm screen, not a cut.
// Between Stage and the Performance the curtains are closed: then they stay closed instead.
export default function Loading() {
  return (
    <KeepClosed>
      <LogoScreen />
    </KeepClosed>
  );
}
