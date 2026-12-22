import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import type { ExerciseRow } from "@/lib/exercise/model";
import { ExerciseScreen, Intro } from "@/app/exercise/[id]/ExerciseScreen";
import { StreakMoment } from "@/components/StreakMoment";
import { TWISTERS } from "@/lib/stage/twisters";
import { ResultPreview } from "./ResultPreview";

// Development and Vercel previews only (lib/previews.ts): the exercise screen (#43) with example rows.
// /home-preview/exercise?ex=r1|p1|m1|a1&state=intro (default; tap to record for real) | steps (the intro
// without the recorder, for a browser with the mic blocked) | pass | fail | lastfail | unmeasured
// | moment (today's first pass: the streak moment, #79, which goes back to /home-preview)
const ROWS: Record<string, ExerciseRow> = {
  r1: {
    id: "R1-pace-lock",
    metric: "rate",
    title: "Pace lock",
    instruction: "Read the passage at a steady 140 words a minute.",
    steps: [
      "Read the passage aloud at a calm, steady pace.",
      "Watch the bar: it shows where you should be at 140 words a minute.",
      "If you get ahead of the bar, slow down. If you fall behind, pick it up.",
    ],
    duration_s: 120,
    script:
      "Most people think good speakers talk fast because they are confident. The opposite is usually true. Confident speakers are not in a hurry. They know the room will wait for them, so they give each idea the time it needs to land.",
    goal: "Goal: 125 to 155 words a minute.",
    check_type: "wpm_band",
  },
  p1: {
    id: "P1-swap-the-um",
    metric: "pause",
    title: "Swap the um",
    instruction: "Every time an um is coming, close your mouth and stay silent.",
    steps: ["Answer the prompt shown.", "When you feel an um, uh or like coming, close your lips.", "Stay silent for a beat, then carry on. Silence is allowed."],
    duration_s: 90,
    script: null,
    goal: "Goal: 2 or fewer fillers a minute, or half your usual.",
    check_type: "filler_rate",
  },
  m1: {
    id: "M1-siren",
    metric: "melody",
    title: "Siren",
    instruction: "Glide from your lowest note to your highest and back.",
    steps: [
      "Take a breath. Start on your lowest comfortable note.",
      "Glide up to your highest note on “ooo”, smooth, no jumps.",
      "Glide back down. That’s one siren.",
      "Do three in a row.",
    ],
    duration_s: 60,
    script: null,
    goal: "Goal: 10 or more semitones of range.",
    check_type: "pitch_range",
  },
  a1: {
    id: "A1-tongue-twister",
    metric: "articulation",
    title: "Tongue twister",
    instruction: "Say today's twister three times, clearly and at a good pace.",
    steps: [
      "Read the twister slowly once, in your head or out loud.",
      "Tap to start, then say it three times in a row.",
      "Keep every word clear. Pick up the pace only as fast as you stay clean.",
    ],
    duration_s: 60,
    script: null,
    goal: "Goal: 85% clear, at 110+ words a minute.",
    check_type: "tongue_twister",
  },
};

export default function Preview(props: PageProps<"/home-preview/exercise">) {
  if (previewsOff()) notFound();
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithState searchParams={props.searchParams} />
    </Suspense>
  );
}

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const exercise = ROWS[String(q.ex ?? "m1")] ?? ROWS.m1;
  const state = String(q.state ?? "intro");
  if (state === "moment") return <StreakMoment days={6} home="/home-preview" />;
  if (state === "pass" || state === "fail" || state === "lastfail" || state === "unmeasured") return <ResultPreview exercise={exercise} state={state} />;
  const prompt = exercise.id === "P1-swap-the-um" ? { id: "", text: "What's a small thing that made your week better?" } : exercise.id === "A1-tongue-twister" ? { id: "", text: TWISTERS[Number(q.twister ?? 0) % TWISTERS.length], label: "Today’s twister" } : null;
  if (state === "steps")
    return (
      <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-8">
        <Intro exercise={exercise} prompt={prompt} />
      </main>
    );
  return <ExerciseScreen exercise={exercise} prompt={prompt} today={{ triesUsed: 1, streak: 5, doneToday: false }} />;
}
