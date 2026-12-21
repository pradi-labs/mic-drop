"use client";

import { useEffect, useState } from "react";
import { SubmitMessage, useSubmit } from "@/app/record/submit";
import { wontScore } from "@/lib/analysis/failure";
import type { Kind } from "@/lib/analysis/submit";
import { getLatestRecording, getRecording, type SavedRecording } from "@/lib/device/store";
import { MIN_SECONDS } from "@/lib/recorder/take";
import { kindForOldSet } from "@/lib/stage/performed";
import { createClient } from "@/lib/supabase/client";

const PRIMARY =
  "flex h-[52px] w-full items-center justify-center rounded-full border border-ink bg-ink text-[15px] font-medium text-on-ink disabled:opacity-60";

// A take that was recorded but never scored (offline, a closed app, a failed or stuck analysis)
// can be sent again from the copy on this phone. The kind is passed on, so a first take stays a
// first take. Shows nothing when the recording isn't on this device.
export function SendAgain({ id, kind }: { id: string; kind: Kind }) {
  const [rec, setRec] = useState<SavedRecording | null>(null);
  useEffect(() => {
    let cancelled = false;
    getRecording(id).then((r) => {
      if (!cancelled && r.status === "here") setRec(r.recording);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);
  if (!rec || rec.durationS < MIN_SECONDS) return null;
  return <SendButton key={rec.id} rec={rec} kind={kind} />;
}

function SendButton({ rec, kind }: { rec: SavedRecording; kind: Kind }) {
  // A Performance may no longer be this week's set (lib/stage/performed.ts).
  const submit = useSubmit(rec, true, kind === "performance" ? () => kindForOldSet(createClient(), rec) : kind);
  const busy = submit.phase === "uploading" || submit.phase === "analysing" || submit.phase === "done";
  if (submit.phase === "off") return <SubmitMessage submit={submit} />;
  return (
    <div className="flex flex-col">
      <SubmitMessage submit={submit} />
      <button type="button" onClick={submit.run} disabled={busy} aria-busy={busy} className={PRIMARY}>
        {submit.phase === "uploading" ? "Sending your take…" : submit.phase === "analysing" || submit.phase === "done" ? "Listening back…" : "Send it again"}
      </button>
    </div>
  );
}

type Row = { status: string | null; kind: string | null; error: string | null } | null;

// Stage: the newest take on this phone, if it never got scored. Offline takes have no row yet,
// so their kind comes from the copy on the phone. The first scored take is always the baseline;
// after it, a take of unknown kind (saved before kinds were) is practice, so it can't use up the
// week's one Performance.
export function PendingTake() {
  const [pending, setPending] = useState<{ rec: SavedRecording; kind: Kind } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const rec = await getLatestRecording();
      if (!rec || rec.durationS < MIN_SECONDS) return;
      const supabase = createClient();
      const { data: row, error } = await supabase.from("recordings").select("status, kind, error").eq("id", rec.id).maybeSingle();
      if (error) return; // offline, or can't tell: say nothing
      const r = row as Row;
      if (r && (r.status === "done" || r.status === "processing")) return;
      if (r?.status === "failed" && wontScore(r.error)) return; // sending it again would fail the same way
      let kind = r?.kind as Kind | undefined;
      if (!kind) {
        const { count } = await supabase
          .from("recordings")
          .select("id", { count: "exact", head: true })
          .in("kind", ["baseline", "daily", "performance"])
          .eq("status", "done");
        kind = !count ? "baseline" : rec.kind === "performance" ? "performance" : "daily";
      }
      if (!cancelled) setPending({ rec, kind });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!pending) return null;
  const when = new Date(pending.rec.recordedAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
  return (
    <section aria-label="A take that wasn’t scored" className="flex flex-col gap-3 rounded-[20px] border border-line bg-card p-4">
      <p className="text-[15px] leading-[1.4]">
        <span className="font-medium">Your take from {when} wasn&rsquo;t scored.</span>{" "}
        <span className="text-ink-2">It&rsquo;s saved on this phone.</span>
      </p>
      <SendButton key={pending.rec.id} rec={pending.rec} kind={pending.kind} />
    </section>
  );
}
