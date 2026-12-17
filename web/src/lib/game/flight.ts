// Spotlight Flight (plan 1.5a, "Volume flyer"): the Mic Drop mark flies on your voice. Louder
// lifts it, softer lowers it, silence lets it sink. You read a short script as you fly, and each
// phrase is a gap at the volume it wants: the big words high, the asides low, the sentence
// endings held steady to the last word. Pure functions and one small class, so the game screen,
// the dev preview and a quick script all share them.
//
// Heights are fractions of the play area, 0 at the bottom and 1 at the top. Time is in seconds of
// travel, so a gap "at 8" reaches the mark 8 seconds into the round.

/** The speaker's own soft and loud voice, and the room's noise under them (dBFS), measured before each round. */
export type Calibration = { quiet: number; loud: number; room?: number };

/** Less than this between soft and loud and the game can't tell them apart (iPhone auto gain). */
export const MIN_SPREAD_DB = 6;
/** Less than this between the room and your soft voice and a pause can't be told from speech. */
export const MIN_ABOVE_ROOM_DB = 6;

/** Soft voice flies here, loud voice here; your normal voice is halfway. */
export const SOFT_Y = 0.25;
export const LOUD_Y = 0.75;
const FLOOR_Y = 0.04; // a long silence sinks to here
const CEIL_Y = 0.96;
/** This far below your soft voice counts as silence. */
const SILENCE_BELOW_DB = 9;
/** A pause shorter than this (between words, a breath, a moment to think) holds the mark. */
const HOLD_PAUSE_S = 1.6;
/** Within this much of the room's own noise counts as a pause, however noisy the room. */
const PAUSE_ABOVE_NOISE_DB = 4;
/** Quieter speech holds this long before the mark comes down: the dip between syllables is shorter. */
const HOLD_DIP_S = 0.25;
/** How fast the mark glides to where your voice puts it (per second). */
const GLIDE = 3.5;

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
  // The gym
  [
    { words: "So I joined a gym last week.", level: "normal", end: true },
    { words: "Between you and me,", level: "soft" },
    { words: "I only went for the free water.", level: "soft", end: true },
    { words: "The trainer YELLED", level: "loud" },
    { words: "“one more rep!” right in my face.", level: "normal", end: true },
    { words: "I whispered back,", level: "soft" },
    { words: "“Sir, that was my first rep.”", level: "normal", end: true },
    { words: "So he put me on a treadmill.", level: "normal", end: true },
    { words: "For TWENTY minutes.", level: "loud", end: true },
    { words: "At minute two,", level: "soft" },
    { words: "I saw a man eating a samosa", level: "normal" },
    { words: "on the bench press.", level: "normal", end: true },
    { words: "I said, take me WITH you!", level: "loud", end: true },
    { words: "We walked out together.", level: "normal", end: true },
    { words: "The trainer followed us.", level: "normal", end: true },
    { words: "I thought, this is it,", level: "soft" },
    { words: "I'm in TROUBLE.", level: "loud", end: true },
    { words: "He sat down, ordered two samosas,", level: "normal" },
    { words: "and said, “same time tomorrow?”", level: "normal", end: true },
    { words: "Now I'm a LEGEND", level: "loud" },
    { words: "at the samosa shop next door.", level: "normal", end: true },
    { words: "See you all next YEAR!", level: "loud", end: true },
  ],
  // Mom's voice notes
  [
    { words: "My mom called me yesterday.", level: "normal", end: true },
    { words: "She doesn't text,", level: "soft" },
    { words: "she sends voice notes.", level: "soft", end: true },
    { words: "SEVEN minutes long,", level: "loud" },
    { words: "just to ask if I ate lunch.", level: "normal", end: true },
    { words: "I told her, very quietly,", level: "soft" },
    { words: "“chips count as lunch.”", level: "normal", end: true },
    { words: "She said WHAT?!", level: "loud", end: true },
    { words: "Then silence.", level: "soft", end: true },
    { words: "Then my aunt called.", level: "normal", end: true },
    { words: "Then my other aunt called.", level: "normal", end: true },
    { words: "Then a man I've NEVER met", level: "loud" },
    { words: "called to say he's disappointed.", level: "normal", end: true },
    { words: "By dinner time,", level: "soft" },
    { words: "the whole FAMILY group knew.", level: "loud", end: true },
    { words: "My cousin made a POLL:", level: "loud" },
    { words: "“Do chips count as lunch?”", level: "normal", end: true },
    { words: "Ninety percent said no.", level: "normal", end: true },
    { words: "The other ten percent was me,", level: "soft" },
    { words: "voting from three phones.", level: "normal", end: true },
    { words: "So tomorrow I'm eating a salad,", level: "normal" },
    { words: "on a VIDEO call,", level: "loud" },
    { words: "with all forty of them watching.", level: "normal", end: true },
  ],
  // The job interview
  [
    { words: "I had a job interview today.", level: "normal", end: true },
    { words: "They asked my biggest weakness.", level: "normal", end: true },
    { words: "I leaned in and whispered,", level: "soft" },
    { words: "“honestly? Mondays.”", level: "soft", end: true },
    { words: "Then they asked my STRENGTH.", level: "loud", end: true },
    { words: "I said I can eat a whole pizza", level: "normal" },
    { words: "in ONE meeting.", level: "loud", end: true },
    { words: "They laughed.", level: "normal", end: true },
    { words: "Then they ordered a pizza.", level: "normal", end: true },
    { words: "To test me.", level: "soft", end: true },
    { words: "I ate the WHOLE thing.", level: "loud", end: true },
    { words: "They never called back.", level: "soft", end: true },
    { words: "But the pizza place DID,", level: "loud" },
    { words: "and now I run the place.", level: "normal", end: true },
    { words: "Last week, guess who walked in?", level: "normal", end: true },
    { words: "The HR lady.", level: "loud", end: true },
    { words: "She wanted a job.", level: "normal", end: true },
    { words: "So I leaned in and whispered,", level: "soft" },
    { words: "“What's your biggest weakness?”", level: "normal", end: true },
    { words: "My weakness is still Mondays.", level: "normal", end: true },
    { words: "But my strength? PIZZA.", level: "loud", end: true },
  ],
  // The wedding speech
  [
    { words: "My cousin asked me to give a speech", level: "normal" },
    { words: "at her wedding.", level: "normal", end: true },
    { words: "I practised for a MONTH.", level: "loud", end: true },
    { words: "On the big day,", level: "soft" },
    { words: "the mic stopped working.", level: "soft", end: true },
    { words: "So I said it louder.", level: "normal", end: true },
    { words: "Then LOUDER.", level: "loud", end: true },
    { words: "Then an uncle at the back", level: "normal" },
    { words: "stood up and shouted, “WHAT?!”", level: "loud", end: true },
    { words: "So I started again,", level: "normal" },
    { words: "from the very top.", level: "normal", end: true },
    { words: "By the third try,", level: "soft" },
    { words: "the whole hall was saying it with me.", level: "normal", end: true },
    { words: "Grandma knew every WORD.", level: "loud", end: true },
    { words: "She had never heard it before.", level: "soft", end: true },
    { words: "Then the DJ gave up", level: "loud" },
    { words: "and handed me his mic.", level: "normal", end: true },
    { words: "The bride was crying.", level: "normal", end: true },
    { words: "Not happy tears.", level: "soft", end: true },
    { words: "But we got a STANDING ovation.", level: "loud", end: true },
    { words: "Mic drop.", level: "normal", end: true },
  ],
  // The neighbour's WiFi
  [
    { words: "My WiFi died on Sunday.", level: "normal", end: true },
    { words: "So I borrowed my neighbour's.", level: "normal", end: true },
    { words: "Don't tell him.", level: "soft", end: true },
    { words: "The password was “password”.", level: "normal", end: true },
    { words: "I felt like a HACKER.", level: "loud", end: true },
    { words: "Then the internet got slow.", level: "normal", end: true },
    { words: "Really slow.", level: "soft", end: true },
    { words: "Because HE was downloading", level: "loud" },
    { words: "the entire cricket season.", level: "normal", end: true },
    { words: "So I knocked on his door,", level: "normal" },
    { words: "and very politely asked,", level: "soft" },
    { words: "“Could you pause it, please?”", level: "normal", end: true },
    { words: "He said, “WHO are you?”", level: "loud", end: true },
    { words: "I said, “I'm the guy", level: "normal" },
    { words: "who knows your PASSWORD.”", level: "loud", end: true },
    { words: "He went very quiet.", level: "soft", end: true },
    { words: "Then he changed it", level: "normal" },
    { words: "to “password123”.", level: "normal", end: true },
    { words: "Now we watch cricket together.", level: "normal", end: true },
    { words: "Every single Sunday.", level: "normal", end: true },
    { words: "On MY WiFi.", level: "loud", end: true },
  ],
  // Driving with Dad
  [
    { words: "My dad taught me to drive.", level: "normal", end: true },
    { words: "Lesson one,", level: "normal" },
    { words: "he said, “stay calm.”", level: "soft", end: true },
    { words: "Then he SCREAMED", level: "loud" },
    { words: "the whole way to the market.", level: "normal", end: true },
    { words: "I was doing ten kilometres an hour.", level: "normal", end: true },
    { words: "A cyclist overtook us.", level: "soft", end: true },
    { words: "Then a COW overtook us.", level: "loud", end: true },
    { words: "Dad whispered,", level: "soft" },
    { words: "“just park it anywhere.”", level: "normal", end: true },
    { words: "So I parked it in the market.", level: "normal", end: true },
    { words: "Inside the market.", level: "normal", end: true },
    { words: "Next to the ONIONS.", level: "loud", end: true },
    { words: "We bought a kilo,", level: "normal" },
    { words: "since we were already there.", level: "normal", end: true },
    { words: "On the way home,", level: "soft" },
    { words: "Dad asked to drive.", level: "normal", end: true },
    { words: "He hit the SAME cow.", level: "loud", end: true },
    { words: "The cow looked at me", level: "normal" },
    { words: "like, “it runs in the family.”", level: "normal", end: true },
    { words: "I passed my test last week.", level: "normal", end: true },
    { words: "Dad still takes the BUS.", level: "loud", end: true },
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

export const PASS_SHARE = 0.7; // clear 70% of the lines...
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
/** Every line must also be held for its last stretch: that's where trailing off happens. */
const TAIL_S = 0.8;
const TAIL_SHARE = 0.6;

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

/**
 * The room's noise from the soft-voice samples: the quietest tenth, which falls in the gaps
 * between "one", "two" and "three". null when there was nothing to hear.
 */
export function roomOf(samples: number[]): number | null {
  const heard = samples.filter((v) => Number.isFinite(v) && v > -100).sort((a, b) => a - b);
  if (heard.length < 10) return null;
  return heard[Math.floor(heard.length * 0.1)];
}

export type GateResult = { inside: number; total: number; tailInside: number; tailTotal: number; cleared: boolean | null };

export class Flight {
  time = 0;
  y = FLOOR_Y;
  env = -90; // your voice's recent peak level, dB
  noise: number; // the room's own level, dB: learnt as you play, from the quiet moments
  pausedFor = 0;
  sinceTop = 0; // since a syllable at the level
  recent = -90; // the loudest syllable lately, dB
  recentAge = 0;
  results: GateResult[];
  readonly end: number;

  constructor(
    readonly cal: Calibration,
    readonly course: Gate[],
  ) {
    this.results = course.map(() => ({ inside: 0, total: 0, tailInside: 0, tailTotal: 0, cleared: null }));
    this.noise = Math.min(cal.room ?? cal.quiet - 12, cal.quiet - 6);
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
    const heard = Number.isFinite(db) ? db : -90;
    const ease = (to: number, tau: number) => (this.env += (to - this.env) * (1 - Math.exp(-dt / tau)));
    // The room's level follows the quietest moments fast and creeps up slowly, so a fan or
    // traffic under your pauses is learnt, and talking for a while doesn't fool it.
    this.noise += (heard - this.noise) * (1 - Math.exp(-dt / (heard < this.noise ? 0.3 : 4)));
    const pause = heard < Math.min(this.noise + PAUSE_ABOVE_NOISE_DB, this.cal.quiet - 3);
    this.pausedFor = pause ? this.pausedFor + dt : 0;
    this.sinceTop += dt;
    this.recentAge += dt;
    if (!pause && (heard > this.recent || this.recentAge > 0.3)) {
      this.recent = heard;
      this.recentAge = 0;
    }
    if (!pause && heard >= this.env - 3) {
      // A syllable at or above the level: rise to it quickly.
      this.sinceTop = 0;
      if (heard > this.env) ease(heard, 0.08);
    } else if (this.sinceTop > HOLD_DIP_S && this.recentAge < 0.6) {
      // Still talking, but quieter for longer than the dip between syllables: follow it down,
      // to your recent syllables, not to the pauses between them.
      ease(this.recent, 0.25);
    } else if (this.pausedFor > HOLD_PAUSE_S) {
      // A long silence: let it sink, slowly. A shorter pause holds the mark where it was.
      ease(heard, 0.8);
    }
    const target = targetHeight(this.env, this.cal);
    this.y += (target - this.y) * (1 - Math.exp(-dt * GLIDE));
    this.time += dt;

    this.course.forEach((g, i) => {
      const r = this.results[i];
      if (r.cleared !== null) return;
      if (this.time >= g.at + GRACE_S && this.time <= g.at + g.length) {
        const inside = Math.abs(this.y - g.center) <= g.size / 2;
        r.total += dt;
        if (inside) r.inside += dt;
        if (this.time >= g.at + g.length - TAIL_S) {
          r.tailTotal += dt;
          if (inside) r.tailInside += dt;
        }
      } else if (this.time > g.at + g.length) {
        const held = r.tailTotal > 0 && r.tailInside / r.tailTotal >= TAIL_SHARE;
        r.cleared = r.total > 0 && r.inside / r.total >= CLEAR_SHARE && held;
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
