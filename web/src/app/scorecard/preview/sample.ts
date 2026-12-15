import type { Transcript, WordChoice, WordGroup } from "@/lib/scorecard/words";

// Made-up words and pitch for the dev preview, in the shapes analysis saves (#22). Nobody's
// real voice or transcript goes in the repo. "~" marks a filler.
const SCRIPT = `So, ~um, I run a small design studio. I basically help early startups figure out
what their product should look like, I think, and I've done it for about four years. ~Uh, most
of my work is, ~like, talking to founders, sketching things quickly and then testing stuff with
real users. What I'm actually proud of is a checkout we rebuilt that kind of doubled sign-ups.
~Um, it probably took three months and a lot of, ~like, back and forth. Right now I'm maybe
looking for a bigger team, and ~uh, basically a chance to lead. I think that's me.`;

const WORDS = SCRIPT.split(/\s+/).filter(Boolean);

export const sampleTranscript: Transcript = (() => {
  let t = 0.4;
  const words = WORDS.map((raw) => {
    const filler = raw.startsWith("~");
    const text = filler ? raw.slice(1) : raw;
    const start = t;
    const end = start + 0.18 + text.length * 0.03;
    t = end + (/[.]$/.test(text) ? 0.7 : 0.08);
    return {
      text,
      start: Math.round(start * 100) / 100,
      end: Math.round(end * 100) / 100,
      filler,
      kind: filler ? ("non_word" as const) : null,
    };
  });
  return { text: words.map((w) => w.text).join(" "), words };
})();

const norm = (s: string) => s.toLowerCase().replace(/[^a-z']/g, "");

function find(phrases: string[]): WordGroup[] {
  const tokens = sampleTranscript.words.map((w) => norm(w.text));
  return phrases
    .map((phrase) => {
      const p = phrase.split(" ");
      const words: number[] = [];
      let count = 0;
      tokens.forEach((_, i) => {
        if (p.every((x, k) => tokens[i + k] === x)) {
          count++;
          words.push(...p.map((_, k) => i + k));
        }
      });
      return { text: phrase, count, words };
    })
    .filter((g) => g.count > 0)
    .sort((a, b) => b.count - a.count);
}

const minutes = (sampleTranscript.words.at(-1)!.end - sampleTranscript.words[0].start) / 60;
const hedges = find(["i think", "maybe", "probably"]);

export const sampleWordChoice: WordChoice = {
  words: sampleTranscript.words.filter((w) => !w.filler).length,
  variety: 0.71,
  overused: find(["basically", "actually"]),
  vague: find(["stuff", "kind of", "things"]),
  vague_count: find(["stuff", "kind of", "things"]).reduce((a, g) => a + g.count, 0),
  hedges,
  hedges_per_min: Math.round((hedges.reduce((a, g) => a + g.count, 0) / minutes) * 10) / 10,
};

// Pauses after each sentence end, as the Pause detail lists them.
export const samplePauseDetail = {
  pauses: sampleTranscript.words.flatMap((w, i) => (/[.]$/.test(w.text) && i < WORDS.length - 1 ? [{ after_word: i }] : [])),
};

// A mostly flat voice (the monotone example's 1.3 semitones), 20 ms frames, gaps between sentences.
export const samplePitchTrack: (number | null)[] = (() => {
  const end = sampleTranscript.words.at(-1)!.end;
  const out: (number | null)[] = [];
  for (let f = 0; f * 0.02 < end; f++) {
    const s = f * 0.02;
    const speaking = sampleTranscript.words.some((w) => s >= w.start && s <= w.end + 0.08);
    out.push(speaking ? Math.round((1.3 * Math.sin(s * 1.7) + 0.6 * Math.sin(s * 5.3)) * 100) / 100 : null);
  }
  return out;
})();
