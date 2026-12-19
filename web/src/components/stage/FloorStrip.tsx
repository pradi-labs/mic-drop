// The front of the stage above the tab bar (design v2): an oak edge with footlights and the
// first few floorboards, 26 px tall (--stage-floor-height). Boards fan out like the Performance's
// perspective floor. Decoration only.
const LIGHTS = [30, 85, 140, 195, 250, 305, 360];
const BOARDS = Array.from({ length: 11 }, (_, i) => i * 39);

export function FloorStrip() {
  return (
    <div aria-hidden="true" className="relative h-[var(--stage-floor-height)] overflow-hidden">
      <svg width="100%" height="110" viewBox="0 0 390 110" preserveAspectRatio="none" className="block">
        <defs>
          <linearGradient id="floor-strip" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--oak-light)" />
            <stop offset="1" stopColor="var(--oak)" />
          </linearGradient>
        </defs>
        <rect width="390" height="110" fill="url(#floor-strip)" />
        {BOARDS.map((x) => (
          <line key={x} x1={x} y1="10" x2={195 + (x - 195) * 1.25} y2="110" stroke="var(--oak-dark)" strokeWidth="1" opacity="0.5" />
        ))}
        <rect y="0" width="390" height="10" fill="var(--oak-dark)" />
        {LIGHTS.map((cx) => (
          <g key={cx}>
            <ellipse cx={cx} cy="6" rx="9" ry="3" fill="var(--footlight)" />
            <ellipse cx={cx} cy="6" rx="3.5" ry="1.6" fill="#FFF7DE" />
          </g>
        ))}
      </svg>
    </div>
  );
}
