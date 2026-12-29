import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ExerciseSkeleton } from "@/components/ScreenSkeletons";
import { createClient } from "@/lib/supabase/server";
import type { ExerciseRow } from "@/lib/exercise/model";
import { ExerciseDone } from "./ExerciseDone";
import { ExerciseScreen, type Prompt, type Today } from "./ExerciseScreen";
import { TRIES_PER_DAY } from "@/lib/stage/model";
import { twisterFor } from "@/lib/stage/twisters";
import { twisterStreak } from "@/lib/greenroom/lineup";
import { localDate } from "@/lib/home/model";
import { RushAndLand } from "./RushAndLand";
import { Siren } from "./Siren";
import { cardsOf, storyOf, tapsNote } from "@/lib/exercise/rush";
import { GameExercise } from "./GameExercise";
import { Failed } from "@/app/record/submit";
import { NOT_IN_APP } from "@/lib/analysis/failure";

// An exercise (#43): steps, record, check, pass or fail. Plan 1.5, 2.2 Exercise.
export default function ExercisePage(props: PageProps<"/exercise/[id]">) {
  return (
    <Suspense fallback={<ExerciseSkeleton />}>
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
    .select("id, metric, title, instruction, steps, duration_s, script, goal, check_type, in_app, green_room")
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
    supabase
      .from("exercise_sessions")
      .select("exercise_id, passed, result")
      .eq("user_id", userId)
      .eq("local_date", day)
      .order("created_at", { ascending: false }),
    supabase.from("streaks").select("current_streak").eq("user_id", userId).maybeSingle(),
  ]);
  const takes = (sessions ?? []).filter((t) => t.exercise_id === exercise.id);
  const today: Today = {
    triesUsed: takes.length,
    streak: streak?.current_streak ?? 0,
    doneToday: (sessions ?? []).some((t) => t.passed),
  };

  // This exercise passed today, or is out of tries: no more takes today, just how it went (also
  // where Stage's "See today's result" lands).
  const passedThis = takes.some((t) => t.passed);
  if (passedThis || takes.length >= TRIES_PER_DAY) {
    const pass = takes.find((t) => t.passed) ?? takes[0];
    const result = pass?.result as Record<string, unknown> | null | undefined;
    const summary = result?.summary;
    return <ExerciseDone exercise={exercise} passed={passedThis} summary={typeof summary === "string" ? summary : null} cards={cardsOf(result)} story={storyOf(result)} note={tapsNote(result)} />;
  }

  // An old link to a library exercise (#58): the analysis would refuse the take, so say so before
  // anyone records one. The Green Room's (#81) can be practised too.
  const { in_app, green_room } = data as { in_app: boolean; green_room: boolean };
  if (!in_app && !green_room) return <Failed failure={NOT_IN_APP} />;

  // A game (Spotlight Flight, plan 1.5a) is played and checked on the phone.
  if (exercise.check_type === "game") {
    return (
      <GameExercise
        exerciseId={exercise.id}
        timezone={profile?.timezone ?? null}
        streakDays={today.doneToday ? null : today.streak + 1}
        triesUsed={today.triesUsed}
      />
    );
  }

  // A story on eight cards (#134): with the words first, your own after a few days of practice.
  // Unchecked takes (nobody heard, too short) don't count as practice.
  if (exercise.check_type === "rush_and_land") {
    const { data: before } = await supabase
      .from("exercise_sessions")
      .select("local_date")
      .eq("user_id", userId)
      .eq("exercise_id", exercise.id)
      .not("passed", "is", null)
      .lt("local_date", day);
    const daysDone = new Set((before ?? []).map((t) => t.local_date)).size;
    return <RushAndLand exercise={exercise} day={day} today={today} daysDone={daysDone} />;
  }

  // Siren (#158): the day's sentences, one at a time.
  if (exercise.check_type === "pitch_range") return <Siren exercise={exercise} day={day} today={today} />;

  // Exercises without a script answer a prompt (P1 "Swap the um").
  // The tongue twister (#123) is the day's, the same one Stage shows.
  let prompt: Prompt | null = null;
  if (exercise.check_type === "tongue_twister") {
    prompt = { id: "", text: twisterFor(day), label: "Today’s twister" };
    const { data: passes } = await supabase
      .from("exercise_sessions")
      .select("local_date, passed")
      .eq("user_id", userId)
      .eq("exercise_id", exercise.id)
      .eq("passed", true)
      .order("local_date", { ascending: false });
    today.twisterStreak = twisterStreak(passes ?? [], day);
  } else if (!exercise.script) {
    const { data: prompts } = await supabase.from("prompts").select("id, text");
    prompt = pickOne(prompts ?? []) ?? { id: "", text: "Tell me about yourself." };
  }
  return <ExerciseScreen exercise={exercise} prompt={prompt} today={today} />;
}

// After the cookie read, so it isn't baked into a prerender.
function pickOne<T>(items: T[]): T | null {
  return items.length ? items[Math.floor(Math.random() * items.length)] : null;
}
