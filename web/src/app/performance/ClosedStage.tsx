import { ClosedCurtains, ClosedFloor, Valance } from "@/components/stage/Scene";

/** Closed curtains while the set loads, so the hand-off from Stage never flashes. */
export function ClosedStage() {
  return (
    <main className="relative h-dvh overflow-hidden bg-stage-wall" aria-busy="true">
      <ClosedFloor />
      <ClosedCurtains />
      <Valance open={false} />
    </main>
  );
}
