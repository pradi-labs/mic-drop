// Spotlight Flight (plan 1.5a, "Volume flyer"): the Mic Drop mark flies on your voice. Louder
// lifts it, softer lowers it, silence lets it sink. You read a short script as you fly, and each
// phrase is a gap at the volume it wants: the big words high, the asides low, the sentence
// endings held steady to the last word. Pure functions and one small class, so the game screen,
// the dev preview and a quick script all share them.
//
// Heights are fractions of the play area, 0 at the bottom and 1 at the top. Time is in seconds of
// travel, so a gap "at 8" reaches the mark 8 seconds into the round.

/** The speaker's own soft and loud voice, measured before each round (dBFS). */
export type Calibration = { quiet: number; loud: number };

/** Less than this between soft and loud and the game can't tell them apart (iPhone auto gain). */
export const MIN_SPREAD_DB = 6;

/** Soft voice flies here, loud voice here; your normal voice is halfway. */
export const SOFT_Y = 0.25;
export const LOUD_Y = 0.75;
const FLOOR_Y = 0.04; // a long silence sinks to here
const CEIL_Y = 0.96;
/** This far below your soft voice counts as silence. */
const SILENCE_BELOW_DB = 9;
/** A silence shorter than this (the gap between two words, a breath) holds the mark where it is. */
const HOLD_SILENCE_S = 1.0;

export type Level = "soft" | "normal" | "loud";
const CENTER: Record<Level, number> = { soft: SOFT_Y, normal: 0.5, loud: LOUD_Y };

/** One phrase of the script: the words, how loud, and whether it ends a sentence (hold it). */
export type Beat = { words: string; level: Level; end?: boolean };

/**
 * The scripts, one picked per round: tiny stand-up bits, so you're performing a set, not reading
 * a drill. Loud beats carry the word to punch in capitals; the asides are soft, like leaning in to
 * the front row. Endings are normal and held, not soft: trailing off at the end of a sentence is
 * what the Volume score marks down (plan 1.4, end drop), so the game trains landing the last word.
 */
export const SCRIPTS: Beat[][] = [
  [
    { words: "So I joined a gym last week.", level: "normal", end: true },
    { words: "Between you and me,", level: "soft" },
    { words: "I only went for the free water.", level: "soft", end: true },
    { words: "The trainer YELLED", level: "loud" },
    { words: "“one more rep!” right in my face.", level: "normal", end: true },
    { words: "I whispered back,", level: "soft" },
    { words: "“Sir, that was my first rep.”", level: "normal", end: true },
    { words: "Now I'm a LEGEND", level: "loud" },
    { words: "at the water fountain.", level: "normal", end: true },
    { words: "See you all next YEAR!", level: "loud", end: true },
  ],
  [
    { words: "My mom called me yesterday.", level: "normal", end: true },
    { words: "She doesn't text,", level: "soft" },
    { words: "she sends voice notes.", level: "soft", end: true },
    { words: "SEVEN minutes long", level: "loud" },
    { words: "just to ask if I ate lunch.", level: "normal", end: true },
    { words: "I told her, very quietly,", level: "soft" },
    { words: "“chips count as lunch.”", level: "normal", end: true },
    { words: "She said WHAT?!", level: "loud" },
    { words: "and booked me a doctor.", level: "normal", end: true },
    { words: "For TOMORROW morning.", level: "loud", end: true },
  ],
  [
    { words: "I had a job interview today.", level: "normal", end: true },
    { words: "They asked my biggest weakness.", level: "normal", end: true },
    { words: "I leaned in and whispered,", level: "soft" },
    { words: "“honestly? Mondays.”", level: "soft", end: true },
    { words: "Then they asked my STRENGTH.", level: "loud" },
    { words: "I said I can eat a whole pizza", level: "normal" },
    { words: "in ONE meeting.", level: "loud", end: true },
    { words: "They never called back.", level: "soft", end: true },
    { words: "But the pizza place DID,", level: "loud" },
    { words: "and now I run the place.", level: "normal", end: true },
  ],
];

export type Gate = Beat & { at: number; length: number; center: number; size: number };

const LEAD_IN_S = 3; // flying before the first phrase
const BREATH_S = 0.9; // between phrases
const PER_WORD_S = 0.45; // an unhurried reading pace, about 130 words a minute

/** The gaps for a script: one per phrase, as long as it takes to say. */
export function courseFor(script: Beat[]): Gate[] {
  let at = LEAD_IN_S;
  return script.map((b) => {
    const words = b.words.split(/\s+/).length;
    const length = Math.max(2, words * PER_WORD_S + 0.4);
    const g = { ...b, at, length, center: CENTER[b.level], size: 0.36 };
    at += length + BREATH_S;
    return g;
  });
}

export const PASS_SHARE = 0.7; // clear 7 of 10...
export function passMark(course: Gate[]): number {
  return Math.ceil(course.length * PASS_SHARE);
}
/** ...including two thirds of the loud lines: the punchlines are the point. */
export function loudMark(course: Gate[]): number {
  return Math.ceil((course.filter((g) => g.level === "loud").length * 2) / 3);
}
export function courseEnd(course: Gate[]): number {
  const last = course.at(-1)!;
  return last.at + last.length + 1.5;
}
/** A gap is cleared when the mark spends this share of its length inside it... */
const CLEAR_SHARE = 0.7;
/** ...not counting the first moment, while you move up or down into it. */
const GRACE_S = 0.6;

/** Where your voice wants the mark to be, 0 to 1. */
export function targetHeight(db: number, cal: Calibration): number {
  if (!Number.isFinite(db)) return FLOOR_Y;
  // Below your soft voice it eases down to the floor over SILENCE_BELOW_DB, with no cliff.
  if (db < cal.quiet) return Math.max(FLOOR_Y, SOFT_Y - ((cal.quiet - db) / SILENCE_BELOW_DB) * (SOFT_Y - FLOOR_Y));
  const t = (db - cal.quiet) / Math.max(1, cal.loud - cal.quiet);
  return Math.min(CEIL_Y, SOFT_Y + t * (LOUD_Y - SOFT_Y));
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
  env = -90; // smoothed dB of your voice
  silentFor = 0;
  results: GateResult[];
  readonly end: number;

  constructor(
    readonly cal: Calibration,
    readonly course: Gate[],
  ) {
    this.results = course.map(() => ({ inside: 0, total: 0, cleared: null }));
    this.end = courseEnd(course);
  }

  get done() {
    return this.time >= this.end;
  }
  get cleared() {
    return this.results.filter((r) => r.cleared).length;
  }
  get loudCleared() {
    return this.results.filter((r, i) => r.cleared && this.course[i].level === "loud").length;
  }
  get passed() {
    return this.cleared >= passMark(this.course) && this.loudCleared >= loudMark(this.course);
  }

  /** Advance by dt seconds with the latest reading in dBFS. */
  step(dt: number, db: number) {
    dt = Math.min(dt, 0.1); // a stalled frame doesn't teleport the mark
    const silent = !Number.isFinite(db) || db < this.cal.quiet - SILENCE_BELOW_DB;
    this.silentFor = silent ? this.silentFor + dt : 0;
    // Between words the level drops to the room's noise for a moment: hold the mark there
    // instead of letting it dive. Only a real silence lets it sink, and slowly.
    if (!silent || this.silentFor > HOLD_SILENCE_S) {
      const tau = silent ? 0.6 : db > this.env ? 0.12 : 0.35;
      this.env += (db - this.env) * (1 - Math.exp(-dt / tau));
    }
    const target = targetHeight(this.env, this.cal);
    this.y += (target - this.y) * (1 - Math.exp(-dt * 4.5));
    this.time += dt;

    this.course.forEach((g, i) => {
      const r = this.results[i];
      if (r.cleared !== null) return;
      if (this.time >= g.at + GRACE_S && this.time <= g.at + g.length) {
        r.total += dt;
        if (Math.abs(this.y - g.center) <= g.size / 2) r.inside += dt;
      } else if (this.time > g.at + g.length) {
        r.cleared = r.total > 0 && r.inside / r.total >= CLEAR_SHARE;
      }
    });
  }

  /** The gap the mark is in or heading for next. */
  current(): number {
    const i = this.course.findIndex((g) => this.time <= g.at + g.length);
    return i === -1 ? this.course.length : i;
  }
}

export function summary(cleared: number, of: number): string {
  return `${cleared} of ${of} phrases`;
}

/**
 * Demo players for the dev preview (/home-preview/game?demo=...): a voice that reads the script
 * right, or makes one of the usual mistakes, so you can watch the game catch it.
 */
export const DEMOS = {
  good: "Reads every line at the right volume",
  flat: "Reads everything in one normal voice",
  shy: "Stays soft the whole way",
  shouter: "Shouts every single line",
  trails: "Starts each line right, then trails off",
  nopunch: "Gets it right but never punches the capital words",
} as const;
export type Demo = keyof typeof DEMOS;
export const DEMO_CAL: Calibration = { quiet: -36, loud: -20 };

export function demoVoice(demo: Demo, course: Gate[], time: number): number {
  const g = course.find((g) => time >= g.at + 0.15 && time <= g.at + g.length);
  if (!g) return -75; // a breath between lines
  const inWord = (time - g.at) % 0.45 < 0.33;
  if (!inWord) return -75;
  const at = { soft: DEMO_CAL.quiet, normal: (DEMO_CAL.quiet + DEMO_CAL.loud) / 2, loud: DEMO_CAL.loud };
  const level: Level =
    demo === "flat" ? "normal" : demo === "shy" ? "soft" : demo === "shouter" ? "loud" : demo === "nopunch" && g.level === "loud" ? "normal" : g.level;
  const fade = demo === "trails" ? ((time - g.at) / g.length) * 14 : 0;
  return at[level] - fade + Math.sin(time * 31) * 1.5;
}
