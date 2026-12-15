// Why a take couldn't be scored, in plain words (#27, design: Scorecard-Failed).
// Two sources say the same thing differently: the error the app got back while waiting
// (fromSubmit) and the reason analysis wrote on the recordings row (fromRowError), read later
// on the scorecard page. Both land on one of these.

export type Failure = {
  title: string;
  body: string;
  voice?: string; // the serif line, only when it's on us
  retry: boolean; // Retry is worth a tap
  rerecord: boolean; // offer "Re-record instead"
  signIn?: boolean;
};

const SAFE = "Your recording is safe on this phone, so nothing is lost.";

const OURS: Failure = {
  title: "Couldn’t score this one.",
  body: `Something broke on our side while listening. ${SAFE}`,
  voice: "Not your fault. Ours.",
  retry: true,
  rerecord: true,
};

const LIMIT: Failure = {
  title: "Out of listening for now.",
  body: `The free transcription limit is used up. Try again in a little while. ${SAFE}`,
  retry: true,
  rerecord: false,
};

const OFFLINE: Failure = {
  title: "You’re offline.",
  body: `Connect and tap Retry. ${SAFE}`,
  retry: true,
  rerecord: false,
};

const SLOW: Failure = {
  title: "That took too long.",
  body: `Slow network or a busy server. ${SAFE}`,
  retry: true,
  rerecord: false,
};

const UNREADABLE: Failure = {
  title: "Couldn’t read this recording.",
  body: "The audio didn’t come through in a form we can listen to. Recording it again usually fixes it.",
  retry: false,
  rerecord: true,
};

const SIGNED_OUT: Failure = {
  title: "You’re signed out.",
  body: `Sign in again, then tap Retry. ${SAFE}`,
  retry: false,
  rerecord: false,
  signIn: true,
};

const UPLOAD: Failure = {
  title: "Couldn’t send your take.",
  body: `The upload didn’t go through. ${SAFE}`,
  retry: true,
  rerecord: false,
};

const GONE: Failure = {
  title: "Couldn’t score this one.",
  body: "The copy we were sent is gone. Tap Retry to send it again.",
  retry: true,
  rerecord: true,
};

export function fromSubmit(step: string, status: number | undefined, message: string): Failure {
  const m = message.toLowerCase();
  if (step === "auth" || status === 401) return SIGNED_OUT;
  if (step === "upload" || step === "row") return UPLOAD;
  if (m.includes("no connection")) return OFFLINE;
  if (m.includes("transcription limit")) return LIMIT;
  if (status === 504 || m.includes("too long")) return SLOW;
  if (status === 410 || m.includes("is gone")) return GONE;
  if (m.includes("couldn't read this recording") || m.includes("couldn’t read this recording")) return UNREADABLE;
  return OURS;
}

// recordings.error, as analysis writes it: "transcript: <why>", "couldn't download the audio",
// a decoder message, "analysis: <exception>", "couldn't save the result".
export function fromRowError(error: string | null | undefined): Failure {
  const e = (error ?? "").toLowerCase();
  if (e.includes("transcription limit")) return LIMIT;
  if (e.startsWith("transcript:") || e.startsWith("analysis:") || e.includes("save") || e.includes("download")) return OURS;
  if (e.includes("bad audio path")) return GONE;
  if (e) return UNREADABLE; // anything else comes from reading the audio
  return OURS;
}
