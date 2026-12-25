"use client";

import { useSearchParams } from "next/navigation";
import { BackLink } from "@/app/record/RecordScreen";

/** Back to where the exercise was opened: the Green Room's links say `?from=green-room`, anything else is Stage. */
export function ExerciseBack() {
  return <BackLink href={useSearchParams().get("from") === "green-room" ? "/green-room" : "/"} />;
}
