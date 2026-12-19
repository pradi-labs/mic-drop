import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import type { ExerciseRow } from "@/lib/exercise/model";
import { ExerciseScreen, type Prompt } from "./ExerciseScreen";
import { GameExercise } from "./GameExercise";

// An exercise (#43): steps, record, check, pass or fail. Plan 1.5, 2.2 Exercise.
export default function ExercisePage(props: PageProps<"/exercise/[id]">) {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithExercise params={props.params} />
    </Suspense>
  );
}

async function WithExercise({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === "T5-emotion-range") redirect("/range"); // its own screen (#70)
  const supabase = await createClient();
  const { data } = await supabase
    .from("exercises")
    .select("id, metric, title, instruction, steps, duration_s, script, goal, check_type")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const exercise = data as ExerciseRow;

  // A game (Spotlight Flight, plan 1.5a) is played and checked on the phone.
  if (exercise.check_type === "game") {
    const { data: claims } = await supabase.auth.getClaims();
    const { data: profile } = await supabase
      .from("profiles")
      .select("timezone")
      .eq("id", claims?.claims?.sub ?? "")
      .maybeSingle();
    return <GameExercise exerciseId={exercise.id} timezone={profile?.timezone ?? null} />;
  }

  // Exercises without a script answer a prompt (P1 "Swap the um"); M1 is sung, so it has none.
  let prompt: Prompt | null = null;
  if (!exercise.script && exercise.check_type !== "pitch_range") {
    const { data: prompts } = await supabase.from("prompts").select("id, text");
    prompt = pickOne(prompts ?? []) ?? { id: "", text: "Tell me about yourself." };
  }
  return <ExerciseScreen exercise={exercise} prompt={prompt} />;
}

// After the cookie read, so it isn't baked into a prerender.
function pickOne<T>(items: T[]): T | null {
  return items.length ? items[Math.floor(Math.random() * items.length)] : null;
}
