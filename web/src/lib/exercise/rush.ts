// Rush and Land (#134): go fast through the details and the energy, slow down for the moments
// that matter. Round 1 is a story to read, timed on the phone by the taps between its parts.
// Round 2 is a longer one (stories.ts) in plain text on eight cards, to tell in your own style:
// recorded, and checked by the analysis (app/cards.py).

export type Speed = "fast" | "slow";

export type Card = { name: string; speed: Speed; feel: string };

/** Round 2. The names and speeds match `check_params.cards` in supabase/seed (test_cards.py checks). */
export const CARDS: Card[] = [
  { name: "The scene", speed: "fast", feel: "details" },
  { name: "The plan", speed: "fast", feel: "details" },
  { name: "What went wrong", speed: "slow", feel: "the moment" },
  { name: "Why it mattered", speed: "fast", feel: "details" },
  { name: "What you did", speed: "fast", feel: "energy" },
  { name: "The turning point", speed: "slow", feel: "the moment" },
  { name: "The ending", speed: "fast", feel: "energy" },
  { name: "What it taught you", speed: "slow", feel: "the meaning" },
];

export const MAX_STORY_S = 300; // the recording stops itself here; a story takes 3 to 4 minutes
export const MIN_CARD_S = 3; // a second tap sooner than this is a slip

/** Round 1, about 90 seconds. One part per card, in the same order of speeds. */
export const STORY: { speed: Speed; feel: string; text: string }[] = [
  { speed: "fast", feel: "details", text: "So it’s a Friday evening in July, I’m at Dadar station, and it’s pouring. I’ve got two bags, one broken umbrella, half a samosa, and a phone on four percent." },
  { speed: "fast", feel: "energy", text: "The train pulls in and everybody runs. I run, my bag gets stuck, somebody’s elbow is in my face, the samosa’s gone, but I’m in! I made it!" },
  { speed: "slow", feel: "the moment", text: "And then I looked down. I had one bag. Not two. My laptop was still on the platform." },
  { speed: "fast", feel: "details", text: "Now, this laptop had everything on it. Four months of work, my final presentation, all my photos, and no backup, because I’d been saying “I’ll do it on Sunday” since about March." },
  { speed: "fast", feel: "energy", text: "So I jump off at the next station, run up the stairs, down the other side, squeeze into a train going back, and I’m counting every single second!" },
  { speed: "slow", feel: "the moment", text: "The platform was almost empty. And there, on a bench, sat an old man. With my bag on his lap." },
  { speed: "fast", feel: "details", text: "He’d missed three trains. His family had called him twice, his dinner was getting cold, and he was completely soaked." },
  { speed: "slow", feel: "the meaning", text: "I asked him why he waited. He said, “I knew you’d come back.” I still think about that. He didn’t know me. But he waited." },
];

/** What goes with a take, for the check: the taps between cards, and each card's word count. The
 * words let the taps time the story when the mic didn't pick up the voice. */
export type Marks = { taps: number[]; words: number[] };

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

export function marksFor(taps: number[], parts: string[]): Marks {
  return { taps, words: parts.map(wordsIn) };
}

/** One bar: a card's name, how it should sound, and its words a minute (null when not measured). */
export type PaceRow = { name: string; speed: Speed; wpm: number | null };

const TOO_FAST_WPM = 320; // tapped through, not read

/** Round 1's pace on each part, from the seconds between taps. */
export function readingPaces(seconds: number[]): PaceRow[] {
  return STORY.map((part, i) => {
    const words = wordsIn(part.text);
    const wpm = seconds[i] > 0 ? Math.round((words * 60) / seconds[i]) : 0;
    return { name: CARDS[i].name, speed: part.speed, wpm: wpm > 0 && wpm <= TOO_FAST_WPM ? wpm : null };
  });
}

/** How much slower the slow parts were, in whole percent, or null if either kind is missing. */
export function slowerBy(rows: PaceRow[]): number | null {
  const mean = (speed: Speed) => {
    const got = rows.flatMap((r) => (r.speed === speed && r.wpm ? [r.wpm] : []));
    return got.length ? got.reduce((a, b) => a + b, 0) / got.length : null;
  };
  const fast = mean("fast");
  const slow = mean("slow");
  return fast && slow ? Math.floor(((fast - slow) / fast) * 100) : null;
}

/** Said above the bars when the voice wasn't heard: the taps timed them, and the take isn't scored. */
export function tapsNote(result: Record<string, unknown> | null | undefined): string | null {
  return result?.timed_by === "taps" ? "Timed by your taps, so you can still see your rhythm." : null;
}

/** The eight cards from a saved result, or null for any other exercise's. */
export function cardsOf(result: Record<string, unknown> | null | undefined): PaceRow[] | null {
  const cards = result?.cards;
  if (!Array.isArray(cards) || !cards.length) return null;
  return cards.map((c) => ({
    name: String(c?.name ?? ""),
    speed: c?.speed === "slow" ? "slow" : "fast",
    wpm: typeof c?.wpm === "number" ? c.wpm : null,
  }));
}
