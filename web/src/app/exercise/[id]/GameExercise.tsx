"use client";

import { useCallback } from "react";
import { localDate } from "@/lib/home/model";
import { createClient } from "@/lib/supabase/client";
import { type FlightOutcome, SpotlightFlight } from "./SpotlightFlight";
import { dataChanged } from "@/lib/tabCache";

/**
 * A game exercise (`check_type = 'game'`, plan 1.5a). It's played and checked on the phone, with
 * no recording, so the round is saved here as an exercise session. A pass counts for the streak
 * like any other.
 */
export function GameExercise({
  exerciseId,
  timezone,
  streakDays,
  triesUsed,
}: {
  exerciseId: string;
  timezone: string | null;
  streakDays: number | null; // today's first pass makes this streak (#79); null once passed today
  triesUsed: number; // rounds saved today before this visit
}) {
  const save = useCallback(
    async (o: FlightOutcome) => {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) return false;
      const { error } = await supabase.from("exercise_sessions").insert({
        user_id: data.user.id,
        exercise_id: exerciseId,
        local_date: localDate(timezone),
        passed: o.passed,
        result: o,
      });
      if (!error) dataChanged();
      return !error;
    },
    [exerciseId, timezone],
  );
  return <SpotlightFlight save={save} streakDays={streakDays} triesUsed={triesUsed} />;
}
