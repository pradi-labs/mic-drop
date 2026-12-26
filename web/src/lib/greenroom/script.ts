// Marked script (docs/prd-marked-script.md): a person's own script, split into phrases, and how
// to say each one. The AI's marks come from the analysis service (analysis/app/script_marks.py),
// which follows the same rules as the marks added by hand here.

export type Cue = "pitch_up" | "pitch_down" | "louder" | "quieter" | "faster" | "slower";

/** `why`: the AI's reason, gone once the person changes the mark. `end`: a paragraph ends here. */
export type Phrase = { text: string; cues: Cue[]; pause: boolean; why: string | null; end: boolean };

export type Script = { id: string; title: string; body: string; phrases: Phrase[] };

/** One mark as the service sends it; `phrase` counts from 0 in the part that was sent. */
export type Mark = { phrase: number; cues: Cue[]; pause: boolean; why: string };

export const CUES: { id: Cue; name: string; opposite: Cue }[] = [
  { id: "pitch_up", name: "Pitch up", opposite: "pitch_down" },
  { id: "pitch_down", name: "Pitch down", opposite: "pitch_up" },
  { id: "louder", name: "Louder", opposite: "quieter" },
  { id: "quieter", name: "Quieter", opposite: "louder" },
  { id: "faster", name: "Faster", opposite: "slower" },
  { id: "slower", name: "Slower", opposite: "faster" },
];

export const MAX_CUES = 2; // on one phrase; the pause is on top. Same in script_marks.py
export const PACE_MIN_WORDS = 5; // same in script_marks.py
export const PART_WORDS = 700; // about 5 minutes, one recording
const PART_PHRASES = 250; // the service's limit, script_marks.py
export const MAX_WORDS = 3500; // five parts
export const MAX_CHARS = 30_000; // the database's limit
export const TITLE_MAX = 80;

const LONG = 14; // words: a longer sentence is split at its commas, or before a joining word
const SHORT = 4; // a piece this long is better than a shorter one
const JOINERS = new Set(["and", "but", "so", "because", "which", "that", "when", "while", "where", "who", "if", "then", "or"]);
const ABBREVIATION = /(?:^|\s)(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e|approx|rs)\.$/i;
const NUMBER = /(?:^|\s)no\.$/i; // "no. 5" is short for number, "I said no." ends the sentence

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

function sentences(paragraph: string): string[] {
  const out: string[] = [];
  let now = "";
  const words = paragraph.split(/\s+/).filter(Boolean);
  for (const [i, word] of words.entries()) {
    now = now ? `${now} ${word}` : word;
    const short = ABBREVIATION.test(now) || (NUMBER.test(now) && /^\d/.test(words[i + 1] ?? ""));
    if (/[.!?…][)"'”’\]]*$/.test(word) && !short) {
      out.push(now);
      now = "";
    }
  }
  return now ? [...out, now] : out;
}

/** A long sentence in pieces someone can say in one go. */
function pieces(sentence: string): string[] {
  const words = sentence.split(" ");
  if (words.length <= LONG) return [sentence];
  // The break nearest two thirds of the way in, so the pieces are even.
  const at = (from: number, to: number, ok: (i: number) => boolean) => {
    const spots = [];
    for (let i = from; i <= Math.min(words.length - 2, to); i++) if (ok(i)) spots.push(i);
    return spots.sort((a, b) => Math.abs(a - 9) - Math.abs(b - 9))[0];
  };
  const comma = (i: number) => /[,;:–—]$/.test(words[i - 1]) || /^[-–—]$/.test(words[i]);
  const joiner = (i: number) => JOINERS.has(words[i].toLowerCase());
  const cut = at(SHORT, LONG, comma) ?? at(SHORT, LONG, joiner) ?? at(2, LONG, comma) ?? at(2, LONG, joiner) ?? 10;
  return [words.slice(0, cut).join(" "), ...pieces(words.slice(cut).join(" "))];
}

export function phrasesOf(body: string): Phrase[] {
  return body.split(/\n+/).flatMap((paragraph) => {
    const texts = sentences(paragraph).flatMap(pieces);
    return texts.map((text, i) => ({ text, cues: [], pause: false, why: null, end: i === texts.length - 1 }));
  });
}

export const isMarked = (p: Phrase) => p.cues.length > 0 || p.pause;

/** The script's words changed: every phrase that's still there, in the same order, keeps its marks. */
export function keepMarks(old: Phrase[], next: Phrase[]): Phrase[] {
  // The same start and end first, so only what's between them needs comparing.
  const most = Math.min(old.length, next.length);
  let head = 0;
  while (head < most && old[head].text === next[head].text) head++;
  let tail = 0;
  while (tail < most - head && old[old.length - 1 - tail].text === next[next.length - 1 - tail].text) tail++;
  const a = old.slice(head, old.length - tail);
  const b = next.slice(head, next.length - tail);

  // Longest common subsequence: same[i][j] is how many phrases a[i..] and b[j..] share, in order.
  const same = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) same[i][j] = a[i].text === b[j].text ? same[i + 1][j + 1] + 1 : Math.max(same[i + 1][j], same[i][j + 1]);
  const middle: (Phrase | null)[] = b.map(() => null);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i].text === b[j].text) middle[j++] = a[i++];
    else if (same[i + 1][j] >= same[i][j + 1]) i++;
    else j++;
  }

  const from = [...old.slice(0, head), ...middle, ...old.slice(old.length - tail)];
  return next.map((p, i) => {
    const was = from[i];
    return was ? { ...was, end: p.end, pause: was.pause && i < next.length - 1 } : p;
  });
}

/** Parts of up to 5 minutes each, as [first, after the last] phrase. Breaks at a paragraph if one ends late enough. */
export function partsOf(phrases: Phrase[]): [number, number][] {
  const counts = phrases.map((p) => wordCount(p.text));
  const parts: [number, number][] = [];
  let from = 0;
  while (from < phrases.length) {
    let to = from;
    let words = 0;
    let paragraph = 0;
    while (to < phrases.length && to - from < PART_PHRASES && (to === from || words + counts[to] <= PART_WORDS)) {
      words += counts[to];
      to++;
      if (phrases[to - 1].end && words >= PART_WORDS * 0.6) paragraph = to;
    }
    if (to < phrases.length && paragraph) to = paragraph;
    parts.push([from, to]);
    from = to;
  }
  return parts;
}

/** Why a cue can't go on this phrase, or null when it can. */
export function cueBlocked(p: Phrase, cue: Cue): string | null {
  if (p.cues.includes(cue)) return null; // it can always come off
  if ((cue === "faster" || cue === "slower") && wordCount(p.text) < PACE_MIN_WORDS) return "Too short to change the pace.";
  const opposite = CUES.find((c) => c.id === cue)?.opposite;
  if (p.cues.filter((c) => c !== opposite).length >= MAX_CUES) return "Two at most. Take one off first.";
  return null;
}

/** Puts a cue on, in place of its opposite, or takes it off. */
export function toggleCue(p: Phrase, cue: Cue): Phrase {
  if (cueBlocked(p, cue)) return p;
  const opposite = CUES.find((c) => c.id === cue)?.opposite;
  const on = p.cues.includes(cue) ? p.cues.filter((c) => c !== cue) : [...p.cues.filter((c) => c !== opposite), cue];
  return { ...p, cues: CUES.map((c) => c.id).filter((c) => on.includes(c)), why: null };
}

/** The AI's marks for one part, in place of what was on it. */
export function applyMarks(phrases: Phrase[], [from, to]: [number, number], marks: Mark[]): Phrase[] {
  const by = new Map(marks.map((m) => [from + m.phrase, m]));
  return phrases.map((p, i) => {
    if (i < from || i >= to) return p;
    const m = by.get(i);
    return { ...p, cues: m ? cleanCues(p.text, m.cues) : [], pause: m?.pause === true && i < phrases.length - 1, why: m?.why || null };
  });
}

function cleanCues(text: string, raw: unknown): Cue[] {
  const list = Array.isArray(raw) ? raw : [];
  let p: Phrase = { text, cues: [], pause: false, why: null, end: false };
  for (const { id } of CUES) if (list.includes(id) && !p.cues.some((c) => CUES.find((x) => x.id === c)?.opposite === id)) p = toggleCue(p, id);
  return p.cues;
}

/** Saved phrases, checked: anything that isn't one is left out. */
export function parsePhrases(raw: unknown): Phrase[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) =>
    r && typeof r.text === "string" && r.text.trim()
      ? [{ text: r.text, cues: cleanCues(r.text, r.cues), pause: r.pause === true, why: typeof r.why === "string" ? r.why : null, end: r.end === true }]
      : [],
  );
}

export function parseMarks(raw: unknown): Mark[] | null {
  const marks = (raw as { marks?: unknown } | null)?.marks;
  if (!Array.isArray(marks)) return null;
  return marks.filter((m): m is Mark => Number.isInteger(m?.phrase) && Array.isArray(m?.cues));
}

/** What to call a script nobody named: its first words. */
export function titleFrom(body: string): string {
  const words = body.trim().split(/\s+/).slice(0, 6).join(" ");
  return words.length > TITLE_MAX ? `${words.slice(0, TITLE_MAX - 1)}…` : words.replace(/[.,;:]$/, "");
}

/** "about 2 min" at a normal speaking pace. */
export function readingTime(words: number): string {
  const min = Math.round(words / 140);
  return min < 1 ? "under a minute" : `about ${min} min`;
}
