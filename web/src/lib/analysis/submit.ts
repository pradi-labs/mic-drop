// Send a take for analysis (#5). Plan 1.3, steps 2 to 4:
//   upload a temporary copy → insert the `recordings` row → POST /api/analyze.
// The analysis service deletes the temporary copy when it's done; audio stays on the device.

import { createClient } from "@/lib/supabase/client";
import type { Device } from "@/lib/device/store";
import { extensionFor, type Take } from "@/lib/recorder/take";
import type { Marks } from "@/lib/exercise/rush";
import { dataChanged, dataUnsettled } from "@/lib/tabCache";

const BUCKET = "recordings";

export type Kind = "baseline" | "daily" | "performance" | "exercise" | "mic_check" | "emotion";

export class SubmitError extends Error {
  constructor(
    message: string,
    public step: "auth" | "upload" | "row" | "analyze" | "cancel",
    public status?: number,
  ) {
    super(message);
  }
}

/**
 * Upload the temporary copy and create the `recordings` row (status 'uploaded').
 * Safe to call again after a failure: an upload that already happened counts as done (the
 * storage rules allow insert but not overwrite), and the row is upserted.
 */
export async function uploadTake(
  take: Take,
  opts: {
    kind?: Kind;
    exerciseId?: string;
    // Emotion range takes (#70): the session and "neutral" or the emotion's id.
    emotion?: { sessionId: string; emotion: string };
    // Rush and Land (#134): when each card was tapped, in seconds, and how many words it has, or
    // that the story was your own (#143).
    marks?: Marks;
    device: Device | null;
    savedOnDevice: boolean;
  },
): Promise<void> {
  const supabase = createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) throw new SubmitError("You're signed out. Sign in again.", "auth");

  // The bucket accepts plain MIME types only ("audio/webm", not "audio/webm;codecs=opus").
  const contentType = take.mimeType.split(";")[0].trim();
  const path = `tmp/${userId}/${take.id}.${extensionFor(take.mimeType)}`;
  const up = await supabase.storage
    .from(BUCKET)
    .upload(path, take.blob, { contentType, upsert: false, cacheControl: "0" });
  if (up.error && !alreadyUploaded(up.error)) throw new SubmitError(up.error.message, "upload");

  const row = await supabase.from("recordings").upsert({
    id: take.id,
    kind: opts.kind ?? "daily",
    prompt_id: take.promptId,
    exercise_id: opts.exerciseId ?? null,
    tmp_audio_path: path,
    saved_device_id: opts.savedOnDevice ? (opts.device?.id ?? null) : null,
    saved_device_label: opts.savedOnDevice ? (opts.device?.label ?? null) : null,
    duration_s: take.durationS,
    mime_type: take.mimeType,
    device: navigator.userAgent,
    status: "uploaded",
    error: null,
    // Only on emotion takes, so other takes don't depend on these columns existing.
    ...(opts.emotion ? { emotion_session_id: opts.emotion.sessionId, emotion: opts.emotion.emotion } : {}),
    ...(opts.marks ? { marks: opts.marks } : {}),
  });
  if (row.error) throw new SubmitError(row.error.message, "row");
  dataChanged(); // a new take: Stage, the Dashboard and Profile count it
}

function alreadyUploaded(err: { message: string; statusCode?: string; status?: number }): boolean {
  return err.statusCode === "409" || err.status === 409 || /already exists|duplicate/i.test(err.message);
}

export type AnalyzeResult = Record<string, unknown>;

/** Score an Emotion range session, or get its saved score (#70). Resolves with its state. */
export async function requestEmotionScore(sessionId: string): Promise<AnalyzeResult> {
  let res: Response;
  try {
    res = await fetch("/api/emotion/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId }),
    });
  } catch {
    dataUnsettled(); // the server may still score it
    throw new SubmitError("No connection. Your takes are saved.", "analyze");
  }
  const body = (await res.json().catch(() => ({}))) as { detail?: string; error?: string };
  if (!res.ok) {
    dataUnsettled();
    throw new SubmitError(body.error ?? body.detail ?? `Scoring failed (${res.status})`, "analyze", res.status);
  }
  dataChanged();
  return body as AnalyzeResult;
}

/** Ask the server route to run the analysis. Resolves with the service's JSON. */
export async function requestAnalysis(recordingId: string, signal?: AbortSignal): Promise<AnalyzeResult> {
  let res: Response;
  try {
    res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recording_id: recordingId }),
      signal,
    });
  } catch (e) {
    // "Cancel, keep the recording": the app stops waiting; the server may still finish, so the
    // tabs keep refreshing for a while (lib/tabCache.ts). The same for a dropped connection.
    dataUnsettled();
    if ((e as Error)?.name === "AbortError") throw new SubmitError("Stopped waiting.", "cancel");
    throw new SubmitError("No connection. Your take is still on this device.", "analyze");
  }
  const body = (await res.json().catch(() => ({}))) as { detail?: string; error?: string };
  if (!res.ok) {
    dataUnsettled(); // a timeout or an error here may still end with a scored take
    throw new SubmitError(body.error ?? body.detail ?? `Analysis failed (${res.status})`, "analyze", res.status);
  }
  dataChanged(); // its scores, an exercise's result, a new focus
  return body as AnalyzeResult;
}
