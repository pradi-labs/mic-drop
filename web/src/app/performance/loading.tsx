import { ClosedStage } from "./ClosedStage";

// While the Performance loads after the rope's curtains close, keep them closed. Without this,
// the app's own loading screen (the paper and the mic) flashed between the two sets of curtains.
export default function Loading() {
  return <ClosedStage />;
}
