// The sound of a video picked from the phone (#93), as a take like a recorded one. Only this
// audio leaves the phone: the video itself is never uploaded. The browser decodes the video's
// sound track, mixes it down to one channel at 16 kHz (what speech-to-text uses) and writes a
// WAV, about 1.9 MB a minute, well under the 25 MB storage limit at HARD_STOP_SECONDS.

import { HARD_STOP_SECONDS, type Take } from "./take";

const RATE = 16_000;
// decodeAudioData needs the whole file in memory, so a phone can run out on a very large one.
export const MAX_VIDEO_MB = 400;

export class VideoError extends Error {}

export async function takeFromVideo(file: File): Promise<Take> {
  if (file.size > MAX_VIDEO_MB * 1024 * 1024)
    throw new VideoError(
      `That video is ${Math.round(file.size / 1024 / 1024)} MB, over the ${MAX_VIDEO_MB} MB limit. Trim it to the talk, or record in 1080p instead of 4K: 5 minutes in 1080p is about 300 MB.`,
    );
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx || typeof OfflineAudioContext === "undefined")
    throw new VideoError("This browser can't read a video's sound. Open Mic Drop in Safari or Chrome.");

  // Read the length first: decoding a long video's sound needs about 23 MB a minute (a
  // 1-hour screen recording, about 1.4 GB), enough to crash a phone's tab before the check.
  const length = await lengthOf(file);
  if (length != null && length > HARD_STOP_SECONDS + 1) throw tooLong(length);

  const data = await file.arrayBuffer();
  const ctx = new Ctx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(data);
  } catch {
    throw new VideoError("Couldn't read the sound in that video. Try one from your camera, or another format.");
  } finally {
    void ctx.close();
  }
  if (decoded.duration > HARD_STOP_SECONDS + 1) throw tooLong(decoded.duration); // no length up front

  // One channel at 16 kHz: the offline context resamples and mixes the channels down.
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const mono = await offline.startRendering();

  return {
    id: crypto.randomUUID(),
    blob: wav(mono.getChannelData(0), RATE),
    mimeType: "audio/wav",
    durationS: mono.duration,
    promptId: null, // a video isn't an answer to one of our prompts
    recordedAt: new Date().toISOString(),
  };
}

/** The length in seconds from the file's metadata, without decoding it. null when the
 *  browser can't tell (no metadata, or no answer within 10 s): then the decode checks it. */
export function lengthOf(file: File, waitMs = 10_000): Promise<number | null> {
  const url = URL.createObjectURL(file);
  const el = document.createElement(file.type.startsWith("audio/") ? "audio" : "video");
  el.preload = "metadata";
  el.muted = true;
  return new Promise<number | null>((resolve) => {
    const timer = setTimeout(() => done(null), waitMs);
    function done(s: number | null) {
      clearTimeout(timer);
      el.onloadedmetadata = el.onerror = null;
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
      resolve(s);
    }
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    el.onerror = () => done(null);
    el.src = url;
  });
}

function tooLong(s: number): VideoError {
  return new VideoError(`That video is ${minutes(s)}. Takes go up to ${HARD_STOP_SECONDS / 60} minutes, so trim it to the part you want scored.`);
}

function minutes(s: number): string {
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return r ? `${m} min ${r} s` : `${m} min`;
}

/** 16-bit PCM WAV, one channel. */
export function wav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true); // fmt chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // one channel
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); // bytes a second
  v.setUint16(32, 2, true); // bytes a sample
  v.setUint16(34, 16, true); // bits a sample
  text(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}
