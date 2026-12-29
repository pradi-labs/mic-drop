"use client";

import { useState } from "react";
import { Result } from "@/app/exercise/[id]/ExerciseScreen";
import { SirenCards } from "@/app/exercise/[id]/Siren";
import { TwisterGame, TwisterResult } from "@/app/exercise/[id]/TwisterGame";
import { type ExerciseRow, type Figure, outcomeFrom } from "@/lib/exercise/model";
import { CARDS } from "@/lib/exercise/rush";
import { cardsFor } from "@/lib/exercise/slides";

// Sample results for the Siren (Exercise-Pass, Exercise-Fail): Aditya on a 5-day streak.
const GOAL = "Goal 8 or more";
const FIGURE: Record<string, Figure | null> = {
  pass: { number: "11.4", unit: "semitones of range", goal: GOAL },
  fail: { number: "6.1", unit: "semitones of range", goal: GOAL },
  lastfail: { number: "7.4", unit: "semitones of range", goal: GOAL },
  unmeasured: null,
};

// The tongue twister (#123), as the analysis replies.
const TWISTER_GOAL = "Goal 85% at 110+ words a minute";
const TWISTER: Record<string, Figure | null> = {
  pass: { number: "95%", unit: "of the words clear", goal: TWISTER_GOAL, tip: "At 128 words a minute." },
  fail: { number: "71%", unit: "of the words clear", goal: TWISTER_GOAL, tip: "Tripped on: sells, surely. Slow down for those." },
  lastfail: { number: "92%", unit: "of the words clear", goal: TWISTER_GOAL, tip: "Clear, but slow: 90 words a minute. Try it a little faster." },
  unmeasured: null,
};

// Rush and Land (#134), as the analysis replies.
function rush(state: string) {
  if (state === "unmeasured") {
    const taps = [132, 140, 88, 135, 146, 92, 139, 95];
    const cards = CARDS.map((c, i) => ({ name: c.name, speed: c.speed, wpm: taps[i] }));
    const summary = "We couldn't hear you, so this one doesn't count. Try again closer to the mic.";
    return outcomeFrom({ exercise: { passed: null, result: { summary, cards, timed_by: "taps" } } });
  }
  const wpm = state === "pass" ? [134, 141, 96, 138, 152, 91, 137, 131] : [118, 124, 112, 121, 130, 95, 122, 126];
  const pass = state === "pass";
  const result = {
    slower_pct: pass ? 31 : 8,
    min_slower_pct: 20,
    fast_wpm: pass ? 141 : 123,
    fast_goal_wpm: 124,
    cards: CARDS.map((c, i) => ({ name: c.name, speed: c.speed, wpm: wpm[i] })),
    tip: pass
      ? "You rushed “What it taught you”. Pause before it, then give every word more room."
      : "Pick up the fast cards: they were at 123 words a minute, aim for 124.",
  };
  return outcomeFrom({ exercise: { passed: pass, result } });
}

// Rush and Land, your own story (#143): a made-up one, as the analysis replies.
function own(pass: boolean) {
  const m = (slower_pct: number, why: string) => ({ slower_pct, landed: slower_pct >= 20, why });
  const story = [
    { text: "So it was my first week at the new job, and I had one thing to do, bring the projector for the big client meeting." },
    { text: "I packed it the night before, I set two alarms, I even ironed my shirt, which I never do." },
    { text: "And then I opened the bag, and it was full of my sister’s gym clothes.", moment: m(pass ? 34 : 24, "You find out it has all gone wrong.") },
    { text: "It was ten to nine." },
    { text: "The client was already in the lift, and my manager was smiling at me like everything was fine.", moment: m(pass ? 22 : 9, "Everyone trusts you, and only you know.") },
    { text: "So I ran downstairs, I asked the guard, I asked the canteen, I asked a man who was fixing the printer." },
    { text: "Nobody had one, so I walked back in with nothing in my hands.", moment: m(pass ? 27 : 6, "You have run out of options and go in anyway.") },
    { text: "I drew the whole plan on the whiteboard, really badly, with a green marker that was dying, and they started asking questions, and laughing, and drawing on it too." },
    { text: "They signed that afternoon." },
    { text: "They asked if they could keep the board.", moment: m(pass ? 14 : 3, "The surprise: your worst drawing won them over.") },
    { text: "I learned that people don’t remember your slides, they remember you.", moment: m(pass ? 11 : -4, "This is what the whole story was for.") },
  ];
  const moments = story.filter((l) => l.moment).length;
  const landed = story.filter((l) => l.moment?.landed).length;
  const result = { slower_pct: pass ? 27 : 6, min_slower_pct: 20, landed, min_landed: 2, moments, rest_wpm: 146, story, tip: `You slowed down for ${landed} of your ${moments} big moments.` };
  return outcomeFrom({ exercise: { passed: pass, result } });
}

// 24 sentences, up and down in turn with a gap after each: wide when passing, narrower when not.
// Semitones from the median, every 70 ms.
function sirens(width: number): (number | null)[] {
  return Array.from({ length: 2200 }, (_, i) => {
    const t = (i % 92) / 62;
    return t > 1 ? null : (Math.floor(i / 92) % 2 ? 1 - 2 * t : 2 * t - 1) * width;
  });
}

export function ResultPreview({ exercise, state, ownStory = false }: { exercise: ExerciseRow; ownStory?: boolean; state: "pass" | "fail" | "lastfail" | "unmeasured" }) {
  const passed = state === "pass" ? true : state === "unmeasured" ? null : false;
  const sung = exercise.check_type === "pitch_range";
  if (passed && exercise.check_type === "tongue_twister")
    return <TwisterResult exercise={exercise} outcome={{ passed, summary: "", figure: TWISTER.pass }} paces={[96, 128, 164]} streak={6} />;
  return (
    <Result
      exercise={exercise}
      outcome={ownStory && passed !== null ? own(passed) : exercise.check_type === "rush_and_land" ? rush(state) : { passed, summary: state === "unmeasured" ? "Couldn't hear enough voice to measure." : "", figure: sung ? FIGURE[state] : exercise.check_type === "tongue_twister" ? TWISTER[state] : null }}
      track={sung && passed !== null ? sirens(passed ? 6.5 : 3.5) : null}
      tryNumber={state === "lastfail" ? 3 : 1}
      today={{ triesUsed: 0, streak: 5, doneToday: false }}
      onAgain={() => location.reload()}
    />
  );
}

/** The games mid-take (#136), without a mic: one of the Siren's sentences, or round 2 of the twister. */
export function PlayingPreview({ exercise, text, at = 0 }: { exercise: ExerciseRow; text: string; at?: number }) {
  const [rounds, setRounds] = useState([5.2]);
  const nothing = () => {};
  if (exercise.check_type === "tongue_twister")
    return <TwisterGame exercise={exercise} text={text} rounds={rounds} elapsed={9} live onRound={() => setRounds((r) => [...r, 8])} onStop={nothing} />;
  const cards = cardsFor("2026-12-29");
  const card = cards[Math.min(at, cards.length - 1)] ?? cards[0];
  return <SirenCards exercise={exercise} cards={cards} elapsed={card.start + 2} live tryNumber={1} onStop={nothing} />;
}
