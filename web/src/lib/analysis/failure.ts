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
  toStage?: boolean; // nothing to redo here: the only way on is Stage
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

// Rush and Land, your own story (#143): the AI that finds the big moments is out for the day.
const STORY_LIMIT: Failure = {
  title: "No more story checks today.",
  body: `The free limit is used up. Use a written story today, or tap Retry later. ${SAFE}`,
  retry: true,
  rerecord: true,
};

// The same AI, but only its limit per minute.
const STORY_BUSY: Failure = {
  title: "Too many stories at once.",
  body: `Tap Retry in a minute and we’ll check yours. ${SAFE}`,
  retry: true,
  rerecord: false,
};

const OFFLINE: Failure = {
  title: "You’re offline.",
  body: `Connect and tap Retry. ${SAFE}`,
  retry: true,
  rerecord: false,
};

export const SLOW: Failure = {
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

const NOT_FOUND: Failure = {
  title: "Couldn’t find this take.",
  body: "It isn’t on the server any more, so it can’t be scored. Record a new one.",
  retry: false,
  rerecord: true,
};

const GONE: Failure = {
  title: "Couldn’t score this one.",
  body: "The copy we were sent is gone. Tap Retry to send it again.",
  retry: true,
  rerecord: true,
};

// An old link to a library exercise the app doesn't offer (#58). Another take is refused too.
export const NOT_IN_APP: Failure = {
  title: "This exercise isn’t in the app.",
  body: "It’s in our library, but the app doesn’t use it yet. Pick today’s exercise from Stage.",
  retry: false,
  rerecord: false,
  toStage: true,
};
// The analysis's words: "This exercise isn't in the app…" in the reply, "exercise not in the app" on the row.
const notInApp = (m: string) => m.includes("isn't in the app") || m.includes("not in the app");

// `status` is the analysis service's own (the /api/analyze route passes it through), so the
// kind of failure comes from the status first; words only split the 503s and 422s.
export function fromSubmit(step: string, status: number | undefined, message: string): Failure {
  const m = message.toLowerCase();
  if (step === "auth" || status === 401) return SIGNED_OUT;
  if (step === "upload" || step === "row") return UPLOAD;
  if (status === undefined && m.includes("no connection")) return OFFLINE;
  if (status === 404 || status === 400) return NOT_FOUND; // not this user's, or a bad id
  if (status === 410) return GONE;
  if (status === 422) return notInApp(m) ? NOT_IN_APP : m.includes("wrong place") ? NOT_FOUND : UNREADABLE;
  if (m.includes("transcription limit")) return LIMIT;
  if (m.includes("more stories today")) return STORY_LIMIT;
  if (m.includes("too many stories")) return STORY_BUSY;
  if (status === 504 || m.includes("too long")) return SLOW;
  return OURS;
}

// recordings.error, as analysis writes it: "transcript: <why>", "couldn't download the audio",
// a decoder message, "analysis: <exception>", "couldn't save the result".
/** A take that fails the same way every time it's sent: unreadable audio, or an exercise not in the app. */
export function wontScore(error: string | null | undefined): boolean {
  const f = fromRowError(error);
  return f === UNREADABLE || f === NOT_IN_APP;
}

export function fromRowError(error: string | null | undefined): Failure {
  const e = (error ?? "").toLowerCase();
  if (e.includes("transcription limit")) return LIMIT;
  // Before the "transcript:" prefix: "transcript: Transcription took too long" is SLOW, as it
  // read while waiting.
  if (e.includes("too long") || e.includes("timed out") || e.includes("timeout")) return SLOW;
  if (e.startsWith("transcript:") || e.startsWith("analysis:") || e.startsWith("story:") || e.includes("save") || e.includes("download")) return OURS;
  if (notInApp(e)) return NOT_IN_APP;
  if (e.includes("bad audio path")) return NOT_FOUND;
  if (e) return UNREADABLE; // anything else comes from reading the audio
  return OURS;
}
