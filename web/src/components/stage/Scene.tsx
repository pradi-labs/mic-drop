import { useId } from "react";

// The Performance's stage pieces (design v2, Perf-1 to Perf-6), lifted from the screens' SVG.
// Decoration is aria-hidden; the mic stand is the one picture with a label.

// ---------- Curtains ----------

/**
 * One velvet curtain panel, left side (the right one is mirrored with `flip`). `tie` morphs it
 * from a straight closed panel (0, Perf-2) to a drape tied back at a gold tie-back (1, Perf-4).
 * Width and height are the panel's box in px.
 */
export function Curtain({ width, height, tie, flip = false, z = 3 }: { width: number; height: number; tie: number; flip?: boolean; z?: number }) {
  const id = useId();
  const W = Math.max(0, width);
  const H = Math.max(0, height);
  const y = (v: number) => (v * H) / 670;
  // Drape x stops, as shares of W (Perf-3, Perf-4), eased in from a straight edge.
  const x = (share: number) => W * (1 - (1 - share) * tie);
  const edge =
    tie <= 0
      ? `M0 0 L${W} 0 L${W} ${H} L0 ${H} Z`
      : `M0 0 L${W} 0 C ${x(0.9)} ${y(201)}, ${x(0.35)} ${y(385.4)}, ${x(0.32)} ${y(415.4)} C ${x(0.4)} ${y(455.4)}, ${x(0.75)} ${y(589.6)}, ${x(0.82)} ${H} L0 ${H} Z`;
  const tx = 0.36 * W;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0"
      style={{ [flip ? "right" : "left"]: 0, width: W, height: H, zIndex: z, transform: flip ? "scaleX(-1)" : undefined }}
    >
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block overflow-visible">
        <defs>
          {/* Folds: dark, base, highlight, base, every ~21 px. */}
          <linearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1="0" x2="21.67" y1="0" y2="0" spreadMethod="repeat">
            <stop offset="0" stopColor="var(--velvet-dark)" />
            <stop offset="0.25" stopColor="var(--velvet)" />
            <stop offset="0.5" stopColor="var(--velvet-light)" />
            <stop offset="0.75" stopColor="var(--velvet)" />
            <stop offset="1" stopColor="var(--velvet-dark)" />
          </linearGradient>
          <linearGradient id={`${id}s`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.2" />
            <stop offset="0.22" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.13" />
          </linearGradient>
        </defs>
        <path d={edge} fill={`url(#${id}f)`} />
        <path d={edge} fill={`url(#${id}s)`} />
        {tie <= 0 && <Hem width={W} y={H - 6} />}
        {tie > 0 && (
          <g opacity={tie}>
            <path d={`M0 ${y(409.4)} Q ${0.2 * W} ${y(421.4)} ${tx} ${y(415.4)}`} stroke="var(--gold)" strokeWidth="5" fill="none" strokeLinecap="round" />
            <circle cx={tx} cy={y(419.4)} r="5" fill="var(--gold)" />
            <path d={`M${tx} ${y(423.4)} l-3 16 h6 z`} fill="var(--gold-dark)" />
          </g>
        )}
      </svg>
    </div>
  );
}

// The scalloped shadow at a closed curtain's hem.
function Hem({ width, y }: { width: number; y: number }) {
  const n = Math.max(1, Math.round(width / 21.7));
  const step = width / n;
  let d = `M0 ${y}`;
  for (let i = 0; i < n; i++) d += ` Q ${step * i + step / 2} ${y + 10} ${step * (i + 1)} ${y}`;
  return <path d={`${d} L${width} ${y + 6} L0 ${y + 6} Z`} fill="var(--velvet-dark)" opacity="0.5" />;
}

/** The scalloped valance with gold fringe across the top. `drop` 0..1 slides it down into place. */
export function Valance({ open, drop = 1 }: { open: boolean; drop?: number }) {
  const id = useId();
  const base = open ? 56 : 50;
  const h = base + 22;
  const wave = (yy: number) => {
    let d = `M0 ${yy}`;
    for (let i = 0; i < 9; i++) d += ` Q ${(i * 43.33 + 21.67).toFixed(1)} ${yy + 18} ${((i + 1) * 43.33).toFixed(1)} ${yy}`;
    return d;
  };
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[4]" style={{ transform: `translateY(${(drop - 1) * h}px)` }}>
      <svg width="100%" height={h} viewBox={`0 0 390 ${h}`} preserveAspectRatio="none" className="block">
        <defs>
          <linearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1="0" x2="15" y1="0" y2="0" spreadMethod="repeat">
            <stop offset="0" stopColor="var(--velvet-dark)" />
            <stop offset="0.25" stopColor="var(--velvet)" />
            <stop offset="0.5" stopColor="var(--velvet-light)" />
            <stop offset="0.75" stopColor="var(--velvet)" />
            <stop offset="1" stopColor="var(--velvet-dark)" />
          </linearGradient>
          <linearGradient id={`${id}s`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.25" />
            <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${wave(base)} V0 H0 Z`} fill={`url(#${id}f)`} />
        <path d={`${wave(base)} V0 H0 Z`} fill={`url(#${id}s)`} />
        <path d={wave(base + 2)} fill="none" stroke="var(--gold)" strokeWidth="2.5" />
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d={`M${((i + 1) * 43.33).toFixed(1)} ${base} l-3 12 h6 z`} fill="var(--gold-dark)" />
        ))}
      </svg>
    </div>
  );
}

/** Closed curtains: two panels meeting in the middle above the floor strip (Perf-2). */
export function ClosedCurtains({ share = 1, floor = 110 }: { share?: number; floor?: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3]">
      <div className="absolute inset-x-0 top-0" style={{ bottom: floor }}>
        <PanelPair share={share} />
      </div>
    </div>
  );
}

// Two straight panels, each `share` of half the width, measured from the container.
function PanelPair({ share }: { share: number }) {
  return (
    <div className="absolute inset-0">
      <div className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${share * 50}%` }}>
        <StraightPanel />
      </div>
      <div className="absolute inset-y-0 right-0 -scale-x-100 overflow-hidden" style={{ width: `${share * 50}%` }}>
        <StraightPanel />
      </div>
    </div>
  );
}

// A closed panel drawn at 100% of its box with CSS folds (so it scales to any screen).
function StraightPanel() {
  return (
    <div
      className="absolute inset-0"
      style={{
        background:
          "linear-gradient(180deg, rgba(0,0,0,0.2), rgba(0,0,0,0) 22%, rgba(0,0,0,0.13)), repeating-linear-gradient(90deg, var(--velvet-dark) 0, var(--velvet) 5.4px, var(--velvet-light) 10.8px, var(--velvet) 16.3px, var(--velvet-dark) 21.7px)",
      }}
    />
  );
}

/** The gold-framed title card on the closed curtain (Perf-2). */
export function TitleCard({ name, week }: { name: string; week: number }) {
  return (
    <div
      role="status"
      className="absolute left-1/2 z-[5] w-[250px] -translate-x-1/2 rounded-md border-2 border-gold bg-[#FFF8EC] px-[18px] py-[22px] text-center shadow-[0_0_0_5px_#FFF8EC,0_0_0_6px_var(--gold-dark)]"
      style={{ top: "calc(50% - 122px)" }}
    >
      <p className="text-[11px] font-medium uppercase leading-none tracking-[0.14em] text-gold-dark">Tonight</p>
      <p className="pt-2 pb-1.5 font-voice text-[34px] italic leading-[1.05]">{name}, live</p>
      <p className="text-xs font-medium leading-[1.3] text-ink-2">Week {week} performance · 3 to 5 min</p>
    </div>
  );
}

// ---------- The lit stage ----------

/** Wall, spotlight cone and its lamp. `light` 0..1 fades the cone in. */
export function Backstage({ light }: { light: number }) {
  return (
    <>
      <div aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(180deg, var(--stage-wall), var(--stage-wall-2))" }} />
      <div
        aria-hidden="true"
        className="absolute top-10 left-1/2 h-[720px] w-[300px] -translate-x-1/2"
        style={{
          opacity: light,
          background: "linear-gradient(180deg, rgba(255,243,210,0), rgba(255,243,210,0.65))",
          clipPath: "polygon(44% 0, 56% 0, 90% 100%, 10% 100%)",
        }}
      />
      <div aria-hidden="true" className="absolute top-14 left-1/2 z-[4] h-3.5 w-[34px] -translate-x-1/2 rounded-t-md rounded-b-[14px] bg-steel" />
    </>
  );
}

/** The perspective oak floor with footlights at the front (Perf-4), 204 px from the bottom. */
export function StageFloor({ light = 1 }: { light?: number }) {
  const id = useId();
  return (
    <svg aria-hidden="true" width="100%" height="204" viewBox="0 0 390 204" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 block" style={{ opacity: light }}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--oak-dark)" />
          <stop offset="1" stopColor="var(--oak)" />
        </linearGradient>
      </defs>
      <rect width="390" height="204" fill={`url(#${id})`} />
      {Array.from({ length: 17 }, (_, i) => (
        <line key={i} x1={19.5 + 21.6 * i} y1="0" x2={-195 + 48 * i} y2="204" stroke="var(--oak-dark)" strokeWidth="1" opacity="0.6" />
      ))}
      <ellipse cx="195" cy="120" rx="120" ry="26" fill="#FFF3D2" opacity="0.55" />
      <rect y="190" width="390" height="14" fill="var(--oak-dark)" />
      {[30, 85, 140, 195, 250, 305, 360].map((cx) => (
        <ellipse key={cx} cx={cx} cy="197" rx="9" ry="3" fill="var(--footlight)" />
      ))}
    </svg>
  );
}

/** The floor seen with the curtains closed (Perf-2): flat oak strip, 110 px. */
export function ClosedFloor() {
  const id = useId();
  return (
    <svg aria-hidden="true" width="100%" height="110" viewBox="0 0 390 110" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 block">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--oak-light)" />
          <stop offset="1" stopColor="var(--oak)" />
        </linearGradient>
      </defs>
      <rect width="390" height="110" fill={`url(#${id})`} />
      {Array.from({ length: 11 }, (_, i) => (
        <line key={i} x1={i * 39} y1="10" x2={195 + (i * 39 - 195) * 1.25} y2="110" stroke="var(--oak-dark)" strokeWidth="1" opacity="0.5" />
      ))}
      <rect width="390" height="10" fill="var(--oak-dark)" />
      {[30, 85, 140, 195, 250, 305, 360].map((cx) => (
        <g key={cx}>
          <ellipse cx={cx} cy="6" rx="9" ry="3" fill="var(--footlight)" />
          <ellipse cx={cx} cy="6" rx="3.5" ry="1.6" fill="#FFF7DE" />
        </g>
      ))}
    </svg>
  );
}

/**
 * The tall stand-up mic, 164 px above the bottom. `rise` 0..1 brings it up out of the floor.
 * `height` is 380 on a 844 px screen; on shorter screens the pole shortens so the mic head stays
 * below the prompt card.
 */
export function MicStand({ rise = 1, height = 380 }: { rise?: number; height?: number }) {
  const id = useId();
  const H = Math.round(Math.max(260, Math.min(380, height)));
  const d = H - 380; // the base and pole bottom move up by this much
  return (
    <div className="absolute bottom-[164px] left-1/2 z-[2] w-[120px] -translate-x-1/2 overflow-hidden" style={{ height: H }}>
      <svg
        width="120"
        height={H}
        viewBox={`0 0 120 ${H}`}
        role="img"
        aria-label="Stand-up microphone on a tall stand"
        className="block"
        style={{ transform: `translateY(${(1 - rise) * H}px)` }}
      >
        <defs>
          <linearGradient id={`${id}p`} x1="0" x2="1">
            <stop offset="0" stopColor="var(--steel)" />
            <stop offset="0.45" stopColor="#7C7782" />
            <stop offset="1" stopColor="var(--steel)" />
          </linearGradient>
          <linearGradient id={`${id}g`} x1="0" x2="1">
            <stop offset="0" stopColor="#4A4650" />
            <stop offset="0.4" stopColor="#B9B4BE" />
            <stop offset="1" stopColor="#4A4650" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy={370 + d} rx="46" ry="9" fill="#000" opacity="0.18" />
        <path d={`M22 ${368 + d} Q 60 ${346 + d} 98 ${368 + d} Q 60 ${376 + d} 22 ${368 + d} Z`} fill="var(--steel)" />
        <rect x="56.5" y="94" width="7" height={266 + d} rx="3" fill={`url(#${id}p)`} />
        <rect x="54" y="180" width="12" height="10" rx="2" fill="var(--steel)" />
        <path d="M60 94 l0 -10" stroke="var(--steel)" strokeWidth="6" />
        <rect x="51" y="70" width="18" height="20" rx="4" fill="var(--steel)" />
        <rect x="49" y="30" width="22" height="46" rx="11" fill="var(--steel)" />
        <rect x="47" y="4" width="26" height="34" rx="13" fill={`url(#${id}g)`} />
        {[10, 15, 20, 25, 30].map((yy) => (
          <line key={yy} x1="48" y1={yy} x2="72" y2={yy} stroke="#3A3640" strokeWidth="0.8" opacity="0.6" />
        ))}
        <rect x="48" y="34" width="24" height="3" fill="var(--gold)" />
      </svg>
    </div>
  );
}
