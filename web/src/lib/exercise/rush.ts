// Rush and Land (#134): go fast through the details and the energy, slow down for the moments
// that matter. Two parts, both recorded. With the words: a written story (stories.ts) on eight
// cards, checked card by card (app/cards.py). Then, after a few days, a story of your own with only
// a topic: the AI finds its big moments in the transcript, and the check is whether you slowed down
// for them (app/moments.py). The very first time starts with an example to read, timed by the taps.

export type Speed = "fast" | "slow";

export type Card = { name: string; speed: Speed; feel: string };

/** With the words. The names and speeds match `check_params.cards` in supabase/seed (test_cards.py checks). */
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

export const MIN_OWN_S = 90; // app/moments.py MIN_STORY_S: a shorter story of your own isn't checked
/** Days of practice with the words before the story is your own. */
export const DAYS_WITH_WORDS = 3;

/** Something to tell your own story about, when nothing comes to mind. One a day. */
export const TOPICS = [
  "A day that didn’t go to plan",
  "A time you almost gave up",
  "Something you lost and found again",
  "The first time you did something scary",
  "A trip that went wrong",
  "A time someone surprised you",
  "A mistake you’re glad you made",
];

/** The example, about 90 seconds. One part per card, in the same order of speeds. */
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
 * words let the taps time the story when the mic didn't pick up the voice. Your own story has no
 * cards, so it only says that it's yours. */
export type Marks = { taps: number[]; words: number[] } | { own: true };

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

export function marksFor(taps: number[], parts: string[]): Marks {
  return { taps, words: parts.map(wordsIn) };
}

/** One bar: a card's name, how it should sound, and its words a minute (null when not measured). */
export type PaceRow = { name: string; speed: Speed; wpm: number | null };

const TOO_FAST_WPM = 320; // tapped through, not read

/** The example's pace on each part, from the seconds between taps. */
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

/** Your own story, a phrase at a time. A big moment says whether you slowed down for it, and why it matters. */
export type StoryLine = { text: string; moment: { landed: boolean; slowerPct: number; why: string } | null };

/** Your own story from a saved result, or null for any other take's. */
export function storyOf(result: Record<string, unknown> | null | undefined): StoryLine[] | null {
  const story = result?.story;
  if (!Array.isArray(story) || !story.length) return null;
  return story.map((l) => ({
    text: String(l?.text ?? ""),
    moment: l?.moment ? { landed: l.moment.landed === true, slowerPct: Number(l.moment.slower_pct) || 0, why: String(l.moment.why ?? "") } : null,
  }));
}
