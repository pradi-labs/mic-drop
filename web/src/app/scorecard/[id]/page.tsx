import Link from "next/link";
import { SendAgain } from "@/app/record/SendAgain";
import type { Kind } from "@/lib/analysis/submit";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ScorecardSkeleton } from "@/components/ScreenSkeletons";
import { createClient } from "@/lib/supabase/server";
import { overall, type Features, type ScoreRow } from "@/lib/scorecard/model";
import type { Transcript } from "@/lib/scorecard/words";
import { ScorecardView } from "./ScorecardView";
import { RefreshUntilDone } from "./RefreshUntilDone";
import { Failed } from "@/app/record/submit";
import { type Failure, fromRowError, wontScore } from "@/lib/analysis/failure";
import { inAppExercises } from "@/lib/exercise/inApp";
import { localDate } from "@/lib/home/model";
import { weekNumber } from "@/lib/stage/week";

// Scorecard for one take: /scorecard/[id]. ui-spec → Core screens → Scorecard.
// Reads `scores` and `analyses`; row-level security already limits both to the owner.
export default function ScorecardPage({ params }: PageProps<"/scorecard/[id]">) {
  return (
    <Suspense fallback={<ScorecardSkeleton />}>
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
    .select("id, status, created_at, error, kind, user_id")
    .eq("id", id)
    .maybeSingle();
  if (!recording) notFound();

  if (recording.status !== "done") {
    return <NotReady id={id} kind={recording.kind} status={recording.status} error={recording.error} />;
  }

  const [{ data: scores }, { data: analysis }, previousOverall, fixes, { data: profile }] = await Promise.all([
    supabase.from("scores").select(SCORE_COLUMNS).eq("recording_id", id),
    supabase.from("analyses").select("features, transcript, pitch_track").eq("recording_id", id).maybeSingle(),
    previousTakeOverall(supabase, recording.created_at),
    inAppExercises(supabase),
    supabase.from("profiles").select("timezone, created_at").eq("id", recording.user_id).maybeSingle(),
  ]);
  const tz = profile?.timezone;
  const week = weekNumber(profile?.created_at ? localDate(tz, new Date(profile.created_at)) : localDate(tz), localDate(tz, new Date(recording.created_at)));
  // The weekly Performance (#83). Older `daily` takes (v1, and sets before #83) keep a plain title.
  const isSet = recording.kind === "performance";
  const isBaseline = recording.kind === "baseline";

  return (
    <ScorecardView
      recordedAt={recording.created_at}
      rows={(scores ?? []) as ScoreRow[]}
      features={(analysis?.features ?? null) as Features | null}
      previousOverall={previousOverall}
      pitchTrack={(analysis?.pitch_track ?? null) as (number | null)[] | null}
      transcript={(analysis?.transcript ?? null) as Transcript | null}
      fixes={fixes}
      title={isSet ? `Week ${week} performance` : isBaseline ? "Your baseline" : "Your take"}
      // A Performance is once a week: its scorecard has no "take it again".
      redoHref={isSet ? null : "/record"}
      first={isBaseline && previousOverall == null}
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
// analysed, or failed. None of them is a dead end: each says what to do and links back.
function NotReady({ id, kind, status, error }: { id: string; kind: string | null; status: string | null; error: string | null }) {
  // Audio the analysis couldn't read can't be sent again: only a new take helps.
  const again = status === "failed" && wontScore(error) ? null : <SendAgain id={id} kind={(kind ?? "daily") as Kind} />;
  if (status === "processing") return <RefreshUntilDone again={again} />;
  const failure: Failure =
    status === "failed"
      ? { ...fromRowError(error), retry: false, rerecord: false }
      : {
          // "uploaded": sent, but the analysis never ran (e.g. Cancel before it started).
          title: "Not scored yet.",
          body: "This take was sent but hasn’t been scored. If it’s saved on this phone, send it again. Or take a new one.",
          retry: false,
          rerecord: false,
        };
  if (failure.toStage) return <Failed failure={failure} />; // its one button is Back to Stage
  return (
    <Failed
      failure={failure}
      actions={
        <>
          {again}
          {/* Only a failed Performance goes back there: a practice take must not start the week's one set. */}
          <Link href={kind === "performance" ? "/performance" : "/record"} className="flex h-[52px] items-center justify-center rounded-full border border-line-strong bg-card text-[15px] font-medium">
            Record a new take
          </Link>
          <Link href="/" className="flex h-[52px] items-center justify-center rounded-full border border-line-strong bg-card text-[15px] font-medium">
            Back to Stage
          </Link>
        </>
      }
    />
  );
}
