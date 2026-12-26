"use client";

import { useMemo } from "react";
import { type Sample, ScriptScreen } from "@/app/green-room/prep/script/[id]/ScriptScreen";
import { applyMarks, type Mark, phrasesOf } from "@/lib/greenroom/script";

const BODY = `It’s a Friday evening in July, and I’m running for the last train. I’ve got two bags, a broken umbrella, and a phone on four percent.

I got in. And then I looked down. My laptop was gone.

Four months of hard work. No backup. So I jumped off at the next station and ran all the way back! The platform was almost empty. And guess who was waiting?`;

const MARKS: Mark[] = [
  { phrase: 1, cues: ["faster"], pause: false, why: "Small details. Move through them quickly." },
  { phrase: 4, cues: ["pitch_down"], pause: true, why: "This is the moment everything changes. Let it land." },
  { phrase: 5, cues: ["quieter", "slower"], pause: true, why: "Say how much you lost, and let people feel it." },
  { phrase: 7, cues: ["louder", "faster"], pause: false, why: "You’re running. Let them hear the rush." },
  { phrase: 9, cues: ["pitch_up"], pause: false, why: "A real question. Lift it so they want the answer." },
];

/** The sample's own marks, or every fourth phrase of anything typed in. */
async function sampleMarks(phrases: string[]) {
  await new Promise((r) => setTimeout(r, 900));
  if (phrases[0] === phrasesOf(BODY)[0].text) return { marks: MARKS };
  return { marks: phrases.flatMap((_, i): Mark[] => (i % 4 === 1 ? [{ phrase: i, cues: ["slower"], pause: true, why: "A sample mark. The real app picks these with AI." }] : [])) };
}

export function SampleScript({ id, fail }: { id: string; fail: boolean }) {
  const sample = useMemo<Sample>(() => {
    const phrases = phrasesOf(BODY);
    return {
      script: id === "sample" ? { id, title: "The laptop story", body: BODY, phrases: applyMarks(phrases, [0, phrases.length], MARKS) } : null,
      marks: fail ? async () => ({ error: "Couldn’t mark it this time. Try again, or add marks yourself." }) : sampleMarks,
    };
  }, [id, fail]);
  return <ScriptScreen id={id} home="/home-preview/green-room" sample={sample} />;
}
