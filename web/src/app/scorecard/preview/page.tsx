import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Features, ScoreRow } from "@/lib/scorecard/model";
import { ScorecardView } from "../[id]/ScorecardView";
import { Failed, Waiting } from "@/app/record/submit";
import { fromRowError, fromSubmit } from "@/lib/analysis/failure";
import { samplePauseDetail, samplePitchTrack, sampleTranscript, sampleWordChoice } from "./sample";

// Development only: the scorecard with example rows, until a real take is saved (#22).
// Measured numbers are the analyzer's on the #16 "monotone" clip; the tonality reason is the
// design's example. Words and pitch are made up (./sample).
// /scorecard/preview?state=noisy | partial | short | quiet | rate (Rate weakest, pitch line behind a tap)
// Waiting and failure screens (#27): ?state=waiting | uploading | failed | limit | offline | unreadable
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
  if (state === "waiting" || state === "uploading") return <Waiting phase={state === "waiting" ? "analysing" : "uploading"} />;
  if (state === "failed") return <Failed failure={fromRowError("analysis: ValueError: boom")} />;
  if (state === "limit") return <Failed failure={fromRowError("transcript: The free transcription limit is used up for now.")} />;
  if (state === "offline") return <Failed failure={fromSubmit("analyze", undefined, "No connection. Your take is still on this device.")} />;
  if (state === "unreadable") return <Failed failure={fromSubmit("analyze", 502, "Couldn't read this recording.")} />;
  let rows: ScoreRow[] = [
    row("rate", 2, 100),
    row("pause", 4, 0, samplePauseDetail),
    row("melody", 1, 1.32),
    row("volume", 3, 3.8),
    row("tonality", 3, null, { reasons: ["Your claims end on a rise, like questions."] }),
  ];
  let features: Features = { weakest: "melody", too_short: false, checks: [], word_choice: sampleWordChoice };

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
  if (state === "rate") {
    rows = rows.map((r) => (r.metric === "melody" ? row("melody", 3, 2.6) : r.metric === "rate" ? row("rate", 1, 188) : r));
    features = { ...features, weakest: "rate" };
  }
  if (state === "short") features = { too_short: true, weakest: null, checks: [] };

  return (
    <ScorecardView
      recordedAt="2026-12-14T09:30:00Z"
      rows={state === "short" ? [] : rows}
      features={features}
      previousOverall={2.2}
      pitchTrack={samplePitchTrack}
      transcript={sampleTranscript}
      readOnly
    />
  );
}
