// The streak's icon (#156): a film clapperboard, the one a director snaps shut to start a scene.
// Yellow with ink stripes. Every streak uses this one.

/** `off`: no streak yet, so no yellow. `snap`: it snaps shut as it appears (globals.css). */
export function ClapperIcon({ size = 24, off = false, snap = false }: { size?: number; off?: boolean; snap?: boolean }) {
  const ink = off ? "fill-ink-2" : "fill-ink";
  const board = `${off ? "fill-off stroke-ink-2" : "fill-spotlight stroke-ink"}`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className="shrink-0 overflow-visible" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="14" width="24" height="15" rx="2" className={board} />
      <path d="M4 14h24v5H4z" className={board} />
      <path d="M9 14h4.5l-3 5H6zM18 14h4.5l-3 5H15zM27 14h1v5h-4z" className={ink} />
      {/* The top stick, held open on its hinge at the left. */}
      <g transform="rotate(-17 5 13)">
        <g className={snap ? "clapper-stick" : undefined}>
          <path d="M4 8h24v5H4z" className={board} />
          <path d="M6 8h4.5l3 5H9zM15 8h4.5l3 5H18zM24 8h4v4.5z" className={ink} />
        </g>
      </g>
      {snap && <path d="M30 5l1.5-2M31 9.5l2.5-.5M26 3.5V1" className="clapper-sparks stroke-ink" strokeLinecap="round" fill="none" />}
    </svg>
  );
}
