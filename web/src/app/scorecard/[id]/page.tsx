import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { overall, type Features, type ScoreRow } from "@/lib/scorecard/model";
import type { Transcript } from "@/lib/scorecard/words";
import { ScorecardView } from "./ScorecardView";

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
    .select("id, status, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!recording) notFound();

  if (recording.status !== "done") {
    return <NotReady status={recording.status} />;
  }

  const [{ data: scores }, { data: analysis }, previousOverall] = await Promise.all([
    supabase.from("scores").select(SCORE_COLUMNS).eq("recording_id", id),
    supabase.from("analyses").select("features, transcript, pitch_track").eq("recording_id", id).maybeSingle(),
    previousTakeOverall(supabase, recording.created_at),
  ]);

  return (
    <ScorecardView
      recordedAt={recording.created_at}
      rows={(scores ?? []) as ScoreRow[]}
      features={(analysis?.features ?? null) as Features | null}
      previousOverall={previousOverall}
      pitchTrack={(analysis?.pitch_track ?? null) as (number | null)[] | null}
      transcript={(analysis?.transcript ?? null) as Transcript | null}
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

// The waiting and failed screens are #27; until then, say where the take is.
function NotReady({ status }: { status: string | null }) {
  const failed = status === "failed";
  return (
    <main className="flex min-h-dvh flex-col justify-center gap-4 px-6">
      <p className="font-voice text-[30px] italic leading-[1.15]">
        {failed ? "Couldn’t score this one." : "Still listening back..."}
      </p>
      <p className="text-[15px] leading-normal text-ink-2">
        {failed
          ? "Your recording is still on this device. Try it again from Home."
          : "Scores usually take under 30 seconds. Check back in a moment."}
      </p>
      <Link href="/" className="mt-2 flex h-[52px] items-center justify-center rounded-full bg-ink text-[15px] font-medium text-on-ink">
        Back to Home
      </Link>
    </main>
  );
}
