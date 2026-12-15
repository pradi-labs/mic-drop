// The words half of the scorecard (#26): the transcript and the Word choice card.
// Shapes are what analysis saves (#22): analyses.transcript and analyses.features.word_choice.
// Pure functions only, so the screen and the dev preview share them.

export type TranscriptWord = {
  text: string;
  start: number;
  end: number;
  filler: boolean;
  kind: "non_word" | "filler_word" | null;
};

export type Transcript = { text: string; words: TranscriptWord[] };

// One matched phrase and where it sits: indices into transcript.words.
export type WordGroup = { text: string; count: number; words: number[]; per_min?: number };

export type WordChoice = {
  words: number;
  variety?: number | null; // 0..1, share of different words
  overused?: WordGroup[];
  vague?: WordGroup[];
  vague_count?: number;
  hedges?: WordGroup[];
  hedges_per_min?: number;
};

export type Mark = "filler" | "hedge" | "picked" | null;

export type Segment =
  | { type: "text"; text: string; mark: Mark }
  | { type: "pause" };

const TRAILING_PUNCT = /[.,!?;:…]+$/;

// Words become runs of text with one mark each. Next to each other, words with the same mark
// share one highlight ("kind of"), but not across punctuation ("um, uh" stays two). Punctuation
// sits outside the highlight, as in the design. A tapped overused word (`picked`) wins.
export function segments(
  transcript: Transcript,
  wordChoice: WordChoice | null,
  pauseAfter: Set<number>,
  picked: string | null,
): Segment[] {
  const hedgeAt = new Set<number>();
  for (const g of [...(wordChoice?.hedges ?? []), ...(wordChoice?.vague ?? [])]) {
    for (const i of g.words) hedgeAt.add(i);
  }
  const pickedAt = new Set<number>(wordChoice?.overused?.find((g) => g.text === picked)?.words ?? []);

  const out: Segment[] = [];
  let open: { text: string; mark: Mark } | null = null;
  const flush = () => {
    if (open) out.push({ type: "text", ...open });
    open = null;
  };

  transcript.words.forEach((w, i) => {
    const raw = w.text.trim();
    if (!raw) return;
    const mark: Mark = pickedAt.has(i) ? "picked" : w.filler ? "filler" : hedgeAt.has(i) ? "hedge" : null;
    const punct = raw.match(TRAILING_PUNCT)?.[0] ?? "";
    const core = punct ? raw.slice(0, -punct.length) : raw;
    const space = out.length || open ? " " : "";

    if (open && open.mark === mark && mark !== null) {
      open.text += ` ${core}`;
    } else {
      flush();
      if (space) out.push({ type: "text", text: space, mark: null });
      open = { text: core || raw, mark: core ? mark : null };
    }
    if (punct && core) {
      flush();
      out.push({ type: "text", text: punct, mark: null });
    }
    if (pauseAfter.has(i)) {
      flush();
      out.push({ type: "text", text: " ", mark: null }, { type: "pause" });
    }
  });
  flush();
  return out;
}

// "6 fillers, 4 hedges" on the collapsed row. Neighbouring filler words are one filler
// ("you know").
export function fillerCount(transcript: Transcript): number {
  let n = 0;
  transcript.words.forEach((w, i) => {
    if (w.filler && !transcript.words[i - 1]?.filler) n++;
  });
  return n;
}

export function hedgeCount(wordChoice: WordChoice | null): number {
  return (wordChoice?.hedges ?? []).reduce((a, g) => a + g.count, 0);
}

// Pauses from the Pause score's detail (detail.pauses[].after_word), drawn as small grey pills.
export function pausesAfter(detail: Record<string, unknown> | null | undefined): Set<number> {
  const pauses = detail?.pauses;
  const out = new Set<number>();
  if (!Array.isArray(pauses)) return out;
  for (const p of pauses) {
    const i = (p as { after_word?: unknown })?.after_word;
    if (typeof i === "number") out.add(i);
  }
  return out;
}

export function examples(groups: WordGroup[] | undefined, n = 2): string {
  // Analysis lowercases the phrases; "i think" reads as a typo.
  return (groups ?? []).slice(0, n).map((g) => g.text.replace(/\bi\b/g, "I")).join(", ");
}
