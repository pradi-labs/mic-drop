// A finished recording, as the Record screen hands it on.
// #4 saves it on this device (IndexedDB) and #5 uploads a temporary copy for analysis.

export type Take = {
  id: string; // recording_id: made in the browser, used for IndexedDB (#4) and the recordings row (#5)
  blob: Blob;
  mimeType: string; // e.g. "audio/webm;codecs=opus" (Chrome) or "audio/mp4" (iPhone Safari)
  durationS: number; // measured by the recorder's clock; the server re-measures it with ffmpeg
  promptId: string | null;
  recordedAt: string; // ISO time the recording started
};

/** What the audio player needs: a take, or a recording loaded back from this device. */
export type PlayableAudio = Pick<Take, "blob" | "mimeType" | "durationS" | "recordedAt">;

// Scores need at least this much talking (plan 1.3, ui-spec Record states).
export const MIN_SECONDS = 30;
// The target range shown under the timer.
export const TARGET_MIN_SECONDS = 60;
export const TARGET_MAX_SECONDS = 120;
// Hard stop, so a forgotten recording can't grow past the 25 MB storage limit.
export const HARD_STOP_SECONDS = 300;

/** File extension for a recording's MIME type, used for uploads and "Save a copy". */
export function extensionFor(mimeType: string): string {
  if (mimeType.includes("mp4") || mimeType.includes("aac")) return "m4a";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("wav")) return "wav"; // the sound of an uploaded video (#93)
  return "webm";
}

/** 74 -> "1:14". */
export function formatShort(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** 74 -> "01:14", for the running timer. */
export function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
