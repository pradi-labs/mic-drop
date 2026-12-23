import { ClosedCurtains, Valance } from "@/components/stage/Scene";

/** Closed curtains while the set loads, so the hand-off from Stage never flashes. */
export function ClosedStage() {
  return (
    <main className="relative h-dvh overflow-hidden bg-paper" aria-busy="true">
      <ClosedCurtains />
      <Valance />
    </main>
  );
}
