import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import type { ExerciseRow } from "@/lib/exercise/model";
import { ExerciseScreen, Intro } from "@/app/exercise/[id]/ExerciseScreen";
import { ExerciseSkeleton, RecordSkeleton } from "@/components/ScreenSkeletons";
import { StreakMoment } from "@/components/StreakMoment";
import { TWISTERS } from "@/lib/stage/twisters";
import { RushAndLand } from "@/app/exercise/[id]/RushAndLand";
import { Siren } from "@/app/exercise/[id]/Siren";
import { Twister } from "@/app/exercise/[id]/Twister";
import { PlayingPreview, ResultPreview } from "./ResultPreview";

// Development and Vercel previews only (lib/previews.ts): the exercise screen (#43) with example rows.
// /home-preview/exercise?ex=r5|p1|m1|a1&state=intro (default; tap to record for real) | steps (the intro
// without the recorder, for a browser with the mic blocked) | pass | fail | lastfail | unmeasured
// r5 takes &days=0 (default: the example first) | 1 or 2 (with the words) | 3 (your own story, also with
// state=pass|fail)
// | playing (m1 and a1: mid-take, #136; a1 takes &twister=0 to 39, 4 is the longest, and &used=0 to 2; m1 takes &at=0 to 23, the sentence on screen)
// | moment (today's first pass: the streak moment, #79, which goes back to /home-preview)
const ROWS: Record<string, ExerciseRow> = {
  r5: {
    id: "R5-rush-and-land",
    metric: "rate",
    title: "Rush and Land",
    instruction: "Rush the details, then slow right down for the moments that matter.",
    steps: [
      "Read a short story. The look of each line tells you the speed.",
      "Then tell a longer one in your own style, on eight cards. The words are there for you.",
      "Go fast through the details and the energy. Slow down for the big moments.",
    ],
    duration_s: 300,
    script: null,
    goal: "Goal: fast cards quicker than your usual, and 2 of 3 big moments 20% slower.",
    check_type: "rush_and_land",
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
    instruction: "Slide your voice up through one sentence, then down through the next.",
    steps: [
      "Read each sentence as it appears. The next one comes by itself.",
      "On “Go up”, start low and climb all the way to your highest.",
      "On “Come down”, start high and slide to your lowest. Make it bigger than feels normal.",
    ],
    duration_s: 180,
    script: null,
    goal: "Goal: 8 or more semitones of range.",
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
  if (state === "loading") return q.ex === "record" ? <RecordSkeleton /> : <ExerciseSkeleton />;
  if (state === "moment") return <StreakMoment days={6} home="/home-preview" />;
  if (state === "pass" || state === "fail" || state === "lastfail" || state === "unmeasured") return <ResultPreview exercise={exercise} state={state} ownStory={exercise.id === "R5-rush-and-land" && Number(q.days) >= 3} />;
  const prompt = exercise.id === "P1-swap-the-um" ? { id: "", text: "What's a small thing that made your week better?" } : null;
  const twister = exercise.check_type === "tongue_twister" ? TWISTERS[Number(q.twister ?? 0) % TWISTERS.length] : null;
  if (state === "playing" && (exercise.check_type === "pitch_range" || twister)) return <PlayingPreview exercise={exercise} text={twister ?? ""} at={Number(q.at ?? 0)} />;
  if (state === "steps")
    return (
      <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-8">
        <Intro exercise={exercise} prompt={prompt} />
      </main>
    );
  if (exercise.check_type === "rush_and_land") return <RushAndLand exercise={exercise} day="2026-12-24" today={{ triesUsed: 0, streak: 5, doneToday: false }} daysDone={Number(q.days ?? 0)} />;
  if (exercise.check_type === "pitch_range") return <Siren exercise={exercise} day="2026-12-29" today={{ triesUsed: 0, streak: 5, doneToday: false }} />;
  if (twister) return <Twister exercise={exercise} text={twister} today={{ triesUsed: Number(q.used ?? 0), streak: 5, doneToday: false }} />;
  return <ExerciseScreen exercise={exercise} prompt={prompt} today={{ triesUsed: 1, streak: 5, doneToday: false }} />;
}
