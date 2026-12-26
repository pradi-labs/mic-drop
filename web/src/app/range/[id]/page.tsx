import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RangeReportSkeleton } from "@/components/ScreenSkeletons";
import { createClient } from "@/lib/supabase/server";
import { latestTakes, type Profile, type SessionRow } from "@/lib/range/report";
import { RangeReport } from "./RangeReport";

// Emotion range report (#70): the Range score, how different the emotions sounded, and each
// emotion's score, reason, tip and measured changes, with your takes from this phone.
export default function RangeReportPage(props: PageProps<"/range/[id]">) {
  return (
    <Suspense fallback={<RangeReportSkeleton />}>
      <Report params={props.params} />
    </Suspense>
  );
}

async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const supabase = await createClient();
  // Row security returns only your own session and takes, so "not found" covers "not yours".
  const { data: session } = await supabase
    .from("emotion_sessions")
    .select("id, status, range_score, distinctness, result, error, emotions, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!session) notFound();
  const row = session as SessionRow;
  const [{ data: takes }, { data: emotions }] = await Promise.all([
    supabase.from("emotion_takes").select("recording_id, emotion, created_at, recordings(created_at)").eq("session_id", id),
    supabase.from("emotions").select("id, reference_profile").in("id", row.emotions),
  ]);
  const profiles = Object.fromEntries((emotions ?? []).map((e) => [e.id as string, e.reference_profile as Profile]));
  return <RangeReport session={row} takes={latestTakes(takes ?? [])} profiles={profiles} />;
}
