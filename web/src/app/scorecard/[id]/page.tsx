import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { overall, type Features, type ScoreRow } from "@/lib/scorecard/model";
import type { Transcript } from "@/lib/scorecard/words";
import { ScorecardView } from "./ScorecardView";
import { RefreshUntilDone } from "./RefreshUntilDone";
import { Failed } from "@/app/record/submit";
import { fromRowError } from "@/lib/analysis/failure";
import { inAppExercises } from "@/lib/exercise/inApp";

// Scorecard for one take: /scorecard/[id]. ui-spec → Core screens → Scorecard.
// Reads `scores` and `analyses`; row-level security already limits both to the owner.
export default function ScorecardPage({ params }: PageProps<"/scorecard/[id]">) {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <Scorecard params={params} />
    </Suspense>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCORE_COLUMNS = "id, metric, score, value, basis, detail, user_agrees";

async function Scorecard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: recording } = await supabase
    .from("recordings")
    .select("id, status, created_at, error")
    .eq("id", id)
    .maybeSingle();
  if (!recording) notFound();

  if (recording.status !== "done") {
    return <NotReady status={recording.status} error={recording.error} />;
  }

  const [{ data: scores }, { data: analysis }, previousOverall, fixes] = await Promise.all([
    supabase.from("scores").select(SCORE_COLUMNS).eq("recording_id", id),
    supabase.from("analyses").select("features, transcript, pitch_track").eq("recording_id", id).maybeSingle(),
    previousTakeOverall(supabase, recording.created_at),
    inAppExercises(supabase),
  ]);

  return (
    <ScorecardView
      recordedAt={recording.created_at}
      rows={(scores ?? []) as ScoreRow[]}
      features={(analysis?.features ?? null) as Features | null}
      previousOverall={previousOverall}
      pitchTrack={(analysis?.pitch_track ?? null) as (number | null)[] | null}
      transcript={(analysis?.transcript ?? null) as Transcript | null}
      fixes={fixes}
    />
  );
}

// "3.2, up 0.4": the overall of the take before this one.
async function previousTakeOverall(
  supabase: Awaited<ReturnType<typeof createClient>>,
  before: string,
): Promise<number | null> {
  const { data: prev } = await supabase
    .from("recordings")
    .select("id")
    .eq("status", "done")
    .lt("created_at", before)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!prev) return null;
  const { data } = await supabase.from("scores").select(SCORE_COLUMNS).eq("recording_id", prev.id);
  return overall((data ?? []) as ScoreRow[]);
}

// Not scored yet. The Record screen normally waits for the result itself, so this is a take
// opened from a link: still scoring (refreshes, gives up after two minutes), sent but never
// analysed, or failed. None of them is a dead end: each says what to do and links Home.
function NotReady({ status, error }: { status: string | null; error: string | null }) {
  if (status === "processing") return <RefreshUntilDone />;
  const failure =
    status === "failed"
      ? { ...fromRowError(error), retry: false, rerecord: false }
      : {
          // "uploaded": sent, but the analysis never ran (e.g. Cancel before it started).
          title: "Not scored yet.",
          body: "This take was sent but hasn’t been analysed. Your recording is safe on this phone. Analyse it from Home.",
          retry: false,
          rerecord: false,
        };
  return (
    <Failed
      failure={failure}
      actions={
        <>
          <Link href="/" className="flex h-[52px] items-center justify-center rounded-full border border-ink bg-ink text-[15px] font-medium text-on-ink">
            {status === "failed" ? "Retry from Home" : "Analyse it from Home"}
          </Link>
          <Link href="/record" className="flex h-[52px] items-center justify-center rounded-full border border-line-strong bg-card text-[15px] font-medium">
            Re-record instead
          </Link>
        </>
      }
    />
  );
}
