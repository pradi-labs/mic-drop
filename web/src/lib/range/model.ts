// Emotion range (#70): the trial, the takes, and what each step shows. Pure functions, so the
// screen stays thin and these can be checked on their own.

export type Category = "high_energy" | "low_energy" | "social";
export type Emotion = { id: string; label: string; category: Category; arousal: number; valence: number; cue: string };
export type Sentence = { id: string; text: string };
export type Trial = { seed: number; sentences: Sentence[]; emotions: Emotion[] };

export const SENTENCES_PER_TRIAL = 3;
export const EMOTIONS_PER_TRIAL = 3;
export const MIN_TAKE_S = 5; // shorter than this is a mis-tap: three sentences take longer
export const STOP_AT_S = 30; // a slow, sad read of three sentences is about 20 s
export const TARGET_TEXT = "About 8 to 20 seconds.";
// Two emotions this close on (arousal, valence) sound too alike to tell apart.
export const MIN_APART = 0.6;

export const NEUTRAL = {
  id: "neutral",
  label: "Neutral",
  cue: "Neutral: flat and even, like reading out a shopping list. No feeling on purpose.",
} as const;

/** Mulberry32: a small seeded random in 0..1, so a seed always gives the same trial. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const apart = (a: Emotion, b: Emotion) => Math.hypot(a.arousal - b.arousal, a.valence - b.valence);

/** The rules a trial's 3 emotions follow (#70): never 3 from one group, at least one high
 * energy and at least one low energy or social, and every pair clearly apart on energy and mood. */
export function goodSet(set: Emotion[]): boolean {
  if (new Set(set.map((e) => e.category)).size < 2) return false;
  if (!set.some((e) => e.category === "high_energy")) return false;
  if (!set.some((e) => e.category !== "high_energy")) return false;
  for (let i = 0; i < set.length; i++)
    for (let j = i + 1; j < set.length; j++) if (apart(set[i], set[j]) < MIN_APART) return false;
  return true;
}

/** 3 sentences and 3 emotions for this seed. "New trial" calls it again with the next seed. */
export function pickTrial(emotions: Emotion[], sentences: Sentence[], seed: number): Trial {
  const rand = seeded(seed);
  const picked = shuffle(sentences, rand).slice(0, SENTENCES_PER_TRIAL);
  const order = shuffle(emotions, rand);
  let set: Emotion[] | null = null;
  // First good set in the shuffled order: at most 18 choose 3 = 816 tries.
  outer: for (let i = 0; i < order.length; i++)
    for (let j = i + 1; j < order.length; j++)
      for (let k = j + 1; k < order.length; k++) {
        const s = [order[i], order[j], order[k]];
        if (goodSet(s)) {
          set = s;
          break outer;
        }
      }
  // A bank too small for the rules (never with the seed's 18) still gives a trial.
  return { seed, sentences: picked, emotions: shuffle(set ?? order.slice(0, EMOTIONS_PER_TRIAL), rand) };
}

export type Step = { id: string; label: string; cue: string };

/** Take 1 is neutral, then the 3 emotions in the trial's order. */
export function steps(trial: Trial): Step[] {
  return [NEUTRAL, ...trial.emotions.map((e) => ({ id: e.id, label: e.label, cue: e.cue }))];
}

// ---------- One take's upload and measurement, in the background ----------

export type TakePhase = "sending" | "measuring" | "done" | "failed";

export type SessionState = {
  session_id: string;
  status: "recording" | "scoring" | "done" | "failed";
  range_score: number | null;
  distinctness: number | null;
  error: string | null;
  missing?: string[];
};

/** The session state an /analyze answer carries for an emotion take, if any. */
export function sessionFrom(result: Record<string, unknown>): SessionState | null {
  const emotion = result.emotion as { session?: SessionState | null } | undefined;
  return emotion?.session ?? null;
}

/** Where the whole session stands, from its 4 takes (in step order) and the latest session state. */
export function overall(
  phases: (TakePhase | undefined)[],
  session: SessionState | null,
): "recording" | "waiting" | "take-failed" | "scoring" | "done" | "score-failed" {
  if (phases.length < 4 || phases.some((p) => p === undefined)) return "recording";
  if (phases.some((p) => p === "failed")) return "take-failed";
  if (phases.some((p) => p !== "done")) return "waiting";
  if (session?.status === "done") return "done";
  if (session?.status === "failed") return "score-failed";
  return "scoring";
}

/** What a failed scoring run means for the person. */
export function scoreFailure(error: string | null): { title: string; body: string } {
  if (error === "back tomorrow")
    return {
      title: "The judge is out for today.",
      body: "Your 4 takes are measured and saved. The free judging limit is used up, so tap Retry tomorrow and it scores them then.",
    };
  return {
    title: "Couldn’t score this one.",
    body: "Your 4 takes are measured and saved, so nothing is lost. Tap Retry.",
  };
}
