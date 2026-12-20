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
            <stop offset="0.35" stopColor="var(--velvet)" />
            <stop offset="0.55" stopColor="var(--velvet-light)" />
            <stop offset="0.8" stopColor="var(--velvet)" />
            <stop offset="1" stopColor="var(--velvet-dark)" />
          </linearGradient>
          <linearGradient id={`${id}s`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.18" />
            <stop offset="0.25" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.12" />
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

/**
 * The valance across the top: a 46 px velvet band with a gold line under it and a soft shadow.
 * `drop` 0..1 slides it down into place. Lit (`open`) it has a little sheen.
 */
export function Valance({ open, drop = 1 }: { open: boolean; drop?: number }) {
  const id = useId();
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[6]" style={{ transform: `translateY(${(drop - 1) * 61}px)` }}>
      <svg width="100%" height="61" viewBox="0 0 390 61" preserveAspectRatio="none" className="block">
        <defs>
          <linearGradient id={`${id}v`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--velvet-dark)" />
            <stop offset="0.7" stopColor={open ? "var(--velvet)" : "var(--velvet-dark)"} />
            <stop offset="1" stopColor="var(--velvet-dark)" />
          </linearGradient>
          <linearGradient id={`${id}s`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.35" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="390" height="46" fill={`url(#${id}v)`} />
        <rect y="45" width="390" height="1.5" fill="var(--gold-line)" />
        <rect y="46.5" width="390" height="14" fill={`url(#${id}s)`} />
      </svg>
    </div>
  );
}

/** Closed curtains: two panels meeting in the middle, top to bottom (Perf-2; no floor). */
export function ClosedCurtains({ share = 1 }: { share?: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3]">
      <PanelPair share={share} />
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
          "linear-gradient(180deg, rgba(0,0,0,0.2), rgba(0,0,0,0) 20%, rgba(0,0,0,0.14)), repeating-linear-gradient(90deg, var(--velvet-dark) 0, var(--velvet) 7.6px, var(--velvet-light) 11.9px, var(--velvet) 17.4px, var(--velvet-dark) 21.7px)",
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

// ---------- The speaker's view (#97, design Perf-3 to Perf-5) ----------
// Curtains open on what the speaker sees from the stage: the house in the dark with the audience
// facing you under a spotlight, the stage's edge in gold, the dark boards at your feet, and your
// mic right in front of you, seen from behind. Laid out from the bottom of the screen, as the
// design is (844 px tall): on a shorter screen the house loses some of its top, behind the valance.

/** The stage's edge, px from the top of a screen `h` px tall (604 on 844). */
export function stageEdge(h: number) {
  return h - 240;
}

/** The house, the spotlight's glow, its lamp and its beam. `light` 0..1 fades it in. */
export function House({ height, light = 1, cheer = false }: { height: number; light?: number; cheer?: boolean }) {
  const top = stageEdge(height) + 10 - 614;
  return (
    <div aria-hidden="true" className="absolute inset-0" style={{ opacity: light }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a static drawing, no optimising to do */}
      <img src={cheer ? "/stage/house-cheer.svg" : "/stage/house.svg"} alt="" width={390} height={614} className="absolute inset-x-0 block h-[614px] w-full" style={{ top }} />
      <div
        className="absolute top-[22px] left-1/2 z-[1] h-[260px] w-[340px] -translate-x-1/2"
        style={{ background: `radial-gradient(ellipse at 50% 30%, rgba(255,228,180,${cheer ? 0.69 : 0.55}), rgba(255,200,140,0) 62%)` }}
      />
      <div
        className="absolute top-[52px] left-1/2 z-[2] size-[26px] -translate-x-1/2 rounded-full"
        style={{ background: "radial-gradient(circle, #FFFDF6 0, rgba(255,240,210,0.9) 35%, rgba(255,220,160,0) 72%)" }}
      />
      <div
        className="absolute -inset-x-[30px] top-[60px] z-[2] h-[784px]"
        style={{
          background: cheer
            ? "linear-gradient(180deg, rgba(255,232,190,0.25), rgba(255,232,190,0.09) 70%, rgba(255,232,190,0))"
            : "linear-gradient(180deg, rgba(255,232,190,0.2), rgba(255,232,190,0.07) 70%, rgba(255,232,190,0))",
          clipPath: "polygon(48% 0, 52% 0, 82% 100%, 18% 100%)",
        }}
      />
    </div>
  );
}

/**
 * The stage from its edge to your feet: dark boards, the edge lit gold, a warm pool where you
 * stand. While live, `levels` (0..1, newest last) run along the edge as a gold line (Perf-5).
 */
export function StageFront({ height, light = 1, levels }: { height: number; light?: number; levels?: number[] }) {
  const id = useId();
  const top = stageEdge(height);
  return (
    <div className="absolute inset-x-0 bottom-0 z-[3]" style={{ top, opacity: light, background: "linear-gradient(180deg, #2E1820 0%, #1A0E13 45%, #0E0709 100%)" }}>
      <div aria-hidden="true" className="absolute inset-x-0 -top-px h-0.5 bg-[#FFCF8A] shadow-[0_0_18px_4px_rgba(255,190,110,0.55)]" />
      <div
        aria-hidden="true"
        className="absolute top-1.5 left-1/2 h-[220px] w-[200px] -translate-x-1/2"
        style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(255,226,180,0.35), rgba(255,226,180,0) 70%)" }}
      />
      {levels && levels.length > 1 && (
        <svg role="img" aria-label="Live level meter" width="100%" height="40" viewBox="0 0 390 40" preserveAspectRatio="none" className="absolute inset-x-0 -top-5 block">
          <defs>
            {/* Quiet at the edges, so the line runs into the stage's edge. */}
            <linearGradient id={`${id}w`} x1="0" x2="1">
              <stop offset="0" stopColor="#FFC83D" stopOpacity="0" />
              <stop offset="0.12" stopColor="#FFC83D" />
              <stop offset="0.88" stopColor="#FFC83D" />
              <stop offset="1" stopColor="#FFC83D" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={wave(levels)} fill="none" stroke={`url(#${id}w)`} strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
    </div>
  );
}

// The level line: each reading a peak, alternately up and down from the middle.
function wave(levels: number[]) {
  const n = levels.length;
  return levels
    .map((v, i) => {
      const x = (i / (n - 1)) * 390;
      const amp = Math.min(1, v) * 16 * (i % 2 ? 1 : -1);
      return `${i ? "L" : "M"}${x.toFixed(1)} ${(20 + amp).toFixed(1)}`;
    })
    .join(" ");
}

/**
 * Your mic, right in front of you and seen from behind: the dark grille with a warm rim of
 * light, its gold band and clip, and the stand going down out of the frame. `rise` 0..1 brings it
 * up from below.
 */
export function MicFromBehind({ height, rise = 1 }: { height: number; rise?: number }) {
  const id = useId();
  return (
    <div className="pointer-events-none absolute left-1/2 z-[4] h-[396px] w-[120px] -translate-x-1/2 overflow-hidden" style={{ top: height - 396 }}>
      <svg
        role="img"
        aria-label="Your microphone, seen from behind"
        width="120"
        height="396"
        viewBox="0 0 120 396"
        className="block"
        style={{ transform: `translateY(${(1 - rise) * 396}px)` }}
      >
        <defs>
          <radialGradient id={`${id}g`} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#4A4148" />
            <stop offset="0.6" stopColor="#1A1418" />
            <stop offset="1" stopColor="#0B080A" />
          </radialGradient>
          <pattern id={`${id}m`} width="4" height="4" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="0.7" fill="#5A5058" opacity="0.6" />
          </pattern>
          <linearGradient id={`${id}b`} x1="0" x2="1">
            <stop offset="0" stopColor="#0B080A" />
            <stop offset="0.5" stopColor="#2A2228" />
            <stop offset="1" stopColor="#0B080A" />
          </linearGradient>
        </defs>
        <rect x="57" y="120" width="6" height="276" fill={`url(#${id}b)`} />
        <path d="M44 66 L76 66 L68 118 Q 60 124 52 118 Z" fill={`url(#${id}b)`} />
        <ellipse cx="60" cy="38" rx="30" ry="36" fill={`url(#${id}g)`} />
        <ellipse cx="60" cy="38" rx="30" ry="36" fill={`url(#${id}m)`} />
        <path d="M34 22 A 30 36 0 0 1 86 22" fill="none" stroke="#F4B97C" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
        <rect x="44" y="64" width="32" height="3" rx="1.5" fill="var(--gold-line)" />
      </svg>
    </div>
  );
}
