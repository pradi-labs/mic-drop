import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import type { ExerciseRow } from "@/lib/exercise/model";
import { ExerciseScreen, type Prompt, type Today } from "./ExerciseScreen";
import { localDate } from "@/lib/home/model";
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

  // Today so far: takes of this exercise ("try 2 of 3"), whether any exercise passed today (the
  // streak counts a day once, so only the first pass of the day gets the streak moment, #79) and
  // the streak before today.
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub ?? "";
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  const day = localDate(profile?.timezone);
  const [{ data: sessions }, { data: streak }] = await Promise.all([
    supabase.from("exercise_sessions").select("exercise_id, passed").eq("user_id", userId).eq("local_date", day),
    supabase.from("streaks").select("current_streak").eq("user_id", userId).maybeSingle(),
  ]);
  const today: Today = {
    triesUsed: (sessions ?? []).filter((t) => t.exercise_id === exercise.id).length,
    streak: streak?.current_streak ?? 0,
    doneToday: (sessions ?? []).some((t) => t.passed),
  };

  // A game (Spotlight Flight, plan 1.5a) is played and checked on the phone.
  if (exercise.check_type === "game") {
    return (
      <GameExercise
        exerciseId={exercise.id}
        timezone={profile?.timezone ?? null}
        streakDays={today.doneToday ? null : today.streak + 1}
      />
    );
  }

  // Exercises without a script answer a prompt (P1 "Swap the um"); M1 is sung, so it has none.
  let prompt: Prompt | null = null;
  if (!exercise.script && exercise.check_type !== "pitch_range") {
    const { data: prompts } = await supabase.from("prompts").select("id, text");
    prompt = pickOne(prompts ?? []) ?? { id: "", text: "Tell me about yourself." };
  }
  return <ExerciseScreen exercise={exercise} prompt={prompt} today={today} />;
}

// After the cookie read, so it isn't baked into a prerender.
function pickOne<T>(items: T[]): T | null {
  return items.length ? items[Math.floor(Math.random() * items.length)] : null;
}
