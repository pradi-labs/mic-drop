import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Features, ScoreRow } from "@/lib/scorecard/model";
import { ScorecardView } from "../[id]/ScorecardView";

// Development only: the scorecard with example rows, until a real take is saved (#22).
// Measured numbers are the analyzer's on the #16 "monotone" clip; the tonality reason is the
// design's example. /scorecard/preview?state=noisy | partial | short | quiet
export default function Preview(props: PageProps<"/scorecard/preview">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithState searchParams={props.searchParams} />
    </Suspense>
  );
}

function row(metric: ScoreRow["metric"], score: number | null, value: number | null, detail: ScoreRow["detail"] = null): ScoreRow {
  return {
    id: `preview-${metric}`,
    metric,
    score,
    value,
    basis: metric === "tonality" ? "judgement" : "measured",
    detail,
    user_agrees: null,
  };
}

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const state = (await searchParams).state;
  let rows: ScoreRow[] = [
    row("rate", 2, 100),
    row("pause", 4, 0),
    row("melody", 1, 1.32),
    row("volume", 3, 3.8),
    row("tonality", 3, null, { reasons: ["Your claims end on a rise, like questions."] }),
  ];
  let features: Features = { weakest: "melody", too_short: false, checks: [] };

  if (state === "partial") {
    rows = rows.map((r) =>
      r.metric === "volume"
        ? row("volume", null, null, { status: "too noisy to judge" })
        : r.metric === "tonality"
          ? row("tonality", null, null, { status: "back tomorrow" })
          : r,
    );
  }
  if (state === "noisy") {
    rows = rows.map((r) => (r.metric === "volume" ? row("volume", null, null, { status: "too noisy to judge" }) : r));
  }
  if (state === "quiet") features = { ...features, checks: ["move closer to the mic"] };
  if (state === "short") features = { too_short: true, weakest: null, checks: [] };

  return (
    <ScorecardView
      recordedAt="2026-12-14T09:30:00Z"
      rows={state === "short" ? [] : rows}
      features={features}
      previousOverall={2.2}
      readOnly
    />
  );
}
