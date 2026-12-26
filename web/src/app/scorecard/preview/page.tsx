import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import type { Features, ScoreRow } from "@/lib/scorecard/model";
import { ScorecardView } from "../[id]/ScorecardView";
import { Failed, Waiting } from "@/app/record/submit";
import { RangeReportSkeleton, ScorecardSkeleton } from "@/components/ScreenSkeletons";
import { fromRowError, fromSubmit } from "@/lib/analysis/failure";
import { samplePauseDetail, samplePitchTrack, sampleTranscript, sampleWordChoice } from "./sample";

// Development and Vercel previews only (lib/previews.ts): the scorecard with example rows, until a real take is saved (#22).
// Measured numbers are the analyzer's on the #16 "monotone" clip; the tonality reason is the
// design's example. Words and pitch are made up (./sample).
// /scorecard/preview?state=noisy | partial | short | quiet | rate (Rate weakest, pitch line behind a tap)
// Waiting and failure screens (#27): ?state=waiting | uploading | failed | limit | offline | unreadable | notinapp
// The shape the Tonality judge saves (#23); the words match the made-up transcript.
// ?state=first (the first take, Scorecard-First)
// ?state=tonality (Tonality weakest) | judge-failed | noscores (done, nothing saved)
const TONALITY = {
  reasons: [
    { quote: "What I'm actually proud of is a checkout we rebuilt", why: "Your pitch rose 2.8 semitones at the end, so a proud claim sounds like a question." },
    { quote: "Right now I'm maybe looking for a bigger team", why: "Your voice stayed within 1.4 semitones here, so the ask sounds flat." },
  ],
  try: "End your next claim on a lower note, as if you're putting a full stop on it.",
};

export default function Preview(props: PageProps<"/scorecard/preview">) {
  if (previewsOff()) notFound();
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
  if (state === "loading") return <ScorecardSkeleton />;
  if (state === "loading-range") return <RangeReportSkeleton />;
  if (state === "waiting" || state === "uploading") return <Waiting phase={state === "waiting" ? "analysing" : "uploading"} />;
  if (state === "failed") return <Failed failure={fromRowError("analysis: ValueError: boom")} />;
  if (state === "limit") return <Failed failure={fromRowError("transcript: The free transcription limit is used up for now.")} />;
  if (state === "offline") return <Failed failure={fromSubmit("analyze", undefined, "No connection. Your take is still on this device.")} />;
  if (state === "notinapp") return <Failed failure={fromRowError("exercise not in the app")} />;
  if (state === "unreadable") return <Failed failure={fromSubmit("analyze", 422, "Couldn't read this recording.")} />;
  // Out of 10 (#62), from the plan 1.4 bands where there's a number to go by.
  let rows: ScoreRow[] = [
    row("rate", 4, 100),
    row("pause", 7, 0, samplePauseDetail),
    row("melody", 1, 1.32),
    row("volume", 6, 3.8),
    row("tonality", 5, null, TONALITY),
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
    rows = rows.map((r) => (r.metric === "melody" ? row("melody", 6, 3.0) : r.metric === "rate" ? row("rate", 5, 188) : r));
    features = { ...features, weakest: "rate" };
  }
  if (state === "tonality") {
    rows = rows.map((r) => (r.metric === "tonality" ? row("tonality", 2, null, TONALITY) : r.metric === "melody" ? row("melody", 6, 3.0) : r));
    features = { ...features, weakest: "tonality" };
  }
  if (state === "judge-failed") {
    rows = rows.map((r) => (r.metric === "tonality" ? row("tonality", null, null, { status: "couldn't judge this time" }) : r));
  }
  if (state === "short") features = { too_short: true, weakest: null, checks: [] };

  return (
    <ScorecardView
      recordedAt="2026-12-14T09:30:00Z"
      rows={state === "short" || state === "noscores" ? [] : rows}
      features={features}
      previousOverall={state === "first" ? null : 4.4}
      pitchTrack={samplePitchTrack}
      transcript={sampleTranscript}
      readOnly
      first={state === "first"}
    />
  );
}
