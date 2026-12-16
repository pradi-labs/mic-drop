// Spotlight Flight (plan 1.5a, "Volume flyer"): the Mic Drop mark flies on your voice. Louder
// lifts it, softer lowers it, silence lets it sink. Pure functions and one small class, so the
// game screen, the dev preview and a quick script all share them.
//
// Heights are fractions of the play area, 0 at the bottom and 1 at the top. Time is in seconds of
// travel, so a gate "at 8" reaches the mark 8 seconds into the round.

/** The speaker's own soft and loud voice, measured before each round (dBFS). */
export type Calibration = { quiet: number; loud: number };

/** Less than this between soft and loud and the game can't tell them apart (iPhone auto gain). */
export const MIN_SPREAD_DB = 6;

/** Soft voice flies here, loud voice here; anything in between is in between. */
export const SOFT_Y = 0.25;
export const LOUD_Y = 0.75;
const FLOOR_Y = 0.04; // silence sinks to here
const CEIL_Y = 0.96;
/** This far below your soft voice counts as silence (a breath, a gap between words is held). */
const SILENCE_BELOW_DB = 9;

export type GateKind = "low" | "mid" | "high";
export type Gate = { at: number; length: number; center: number; size: number; kind: GateKind; hold: boolean };

const CENTER: Record<GateKind, number> = { low: SOFT_Y, mid: 0.5, high: LOUD_Y };

function gate(at: number, kind: GateKind, length = 0.7): Gate {
  const hold = length > 2;
  return { at, length, center: CENTER[kind], size: hold ? 0.36 : 0.34, kind, hold };
}

/**
 * The course: about 50 seconds. Soft and loud gates in turn train phrase variety (plan 1.4,
 * 3 to 5 dB between phrases scores best); the two long "hold it" tunnels train keeping your
 * energy to the end instead of trailing off (the end drop).
 */
export const COURSE: Gate[] = [
  gate(4, "mid"),
  gate(8, "low"),
  gate(11.5, "high"),
  gate(15, "low"),
  gate(18.5, "high", 5),
  gate(27, "low"),
  gate(30.5, "high"),
  gate(34, "mid"),
  gate(37.5, "high", 5),
  gate(46, "low"),
];
export const PASS_GATES = 7;
export const COURSE_END = COURSE.at(-1)!.at + COURSE.at(-1)!.length + 2;
/** A gate is cleared when the mark spends this share of its length inside the gap. */
const CLEAR_SHARE = 0.75;

/** Where your voice wants the mark to be, 0 to 1. */
export function targetHeight(db: number, cal: Calibration): number {
  if (!Number.isFinite(db) || db < cal.quiet - SILENCE_BELOW_DB) return FLOOR_Y;
  const t = (db - cal.quiet) / Math.max(1, cal.loud - cal.quiet);
  return Math.min(CEIL_Y, Math.max(FLOOR_Y, SOFT_Y + t * (LOUD_Y - SOFT_Y)));
}

/**
 * Your soft or loud level from a few seconds of samples: the middle of the louder half, so the
 * gaps between words don't drag it down. null when there was nothing to hear.
 */
export function levelOf(samples: number[]): number | null {
  const heard = samples.filter((v) => Number.isFinite(v) && v > -70).sort((a, b) => a - b);
  if (heard.length < 10) return null;
  const top = heard.slice(Math.floor(heard.length / 2));
  return top[Math.floor(top.length / 2)];
}

export type GateResult = { inside: number; total: number; cleared: boolean | null };

export class Flight {
  time = 0;
  y = FLOOR_Y;
  env = -90; // smoothed dB
  results: GateResult[] = COURSE.map(() => ({ inside: 0, total: 0, cleared: null }));

  constructor(readonly cal: Calibration) {}

  get done() {
    return this.time >= COURSE_END;
  }
  get cleared() {
    return this.results.filter((r) => r.cleared).length;
  }
  get passed() {
    return this.cleared >= PASS_GATES;
  }

  /** Advance by dt seconds with the latest reading in dBFS. */
  step(dt: number, db: number) {
    dt = Math.min(dt, 0.1); // a stalled frame doesn't teleport the mark
    // Speech is loud and soft on every syllable: rise fast, fall slowly, so a word gap holds.
    const tau = db > this.env ? 0.06 : 0.3;
    this.env += (db - this.env) * (1 - Math.exp(-dt / tau));
    const target = targetHeight(this.env, this.cal);
    this.y += (target - this.y) * (1 - Math.exp(-dt * 7));
    this.time += dt;

    COURSE.forEach((g, i) => {
      const r = this.results[i];
      if (r.cleared !== null) return;
      if (this.time >= g.at && this.time <= g.at + g.length) {
        r.total += dt;
        if (Math.abs(this.y - g.center) <= g.size / 2) r.inside += dt;
      } else if (this.time > g.at + g.length) {
        r.cleared = r.total > 0 && r.inside / r.total >= CLEAR_SHARE;
      }
    });
  }

  /** The gate the mark is in or heading for next. */
  current(): number {
    const i = COURSE.findIndex((g) => this.time <= g.at + g.length);
    return i === -1 ? COURSE.length : i;
  }
}

export function summary(cleared: number): string {
  return `${cleared} of ${COURSE.length} gaps`;
}
