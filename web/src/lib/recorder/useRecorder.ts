"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HARD_STOP_SECONDS, type Take } from "./take";
import { pitchOf, semitones } from "./pitch";

export type RecorderStatus =
  | "checking" // asking the browser whether the mic is allowed
  | "ready"
  | "starting" // waiting for the mic permission prompt
  | "recording"
  | "stopped"
  | "blocked" // mic permission denied
  | "unsupported" // no MediaRecorder or getUserMedia (old browser, or not https)
  | "error";

/** How loud the voice is right now, for the tip line under the meter. */
export type LevelHint = "ok" | "quiet" | "loud";

export const METER_BARS = 48;
const SAMPLE_MS = 70; // one new meter bar every 70 ms: 48 bars ≈ the last 3.4 s
const QUIET_DBFS = -45; // plan 1.4 flags a median under −35 dBFS; this live hint is looser
const QUIET_AFTER_MS = 4000;
const CLIP_LEVEL = 0.99;

// MP4/AAC first: it plays everywhere, including the iPhone Files app. Newer iPhone Safari can
// also record webm/opus, but Files doesn't treat webm as audio. Browsers without MP4 recording
// (Firefox, older Chrome) fall back to webm.
const MIME_TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm"];

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  return MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

function isSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia
  );
}

/** Peak-normalised RMS in dBFS mapped to 0..1 for the meter (−60 dBFS → 0, 0 dBFS → 1). */
function toMeter(dbfs: number): number {
  return Math.min(1, Math.max(0, (dbfs + 60) / 60));
}

const noSubscribe = () => () => {};

export function useRecorder({ pitch = false, maxSeconds = HARD_STOP_SECONDS }: { pitch?: boolean; maxSeconds?: number } = {}) {
  // Read on the client only; the server render assumes support so the HTML matches.
  const supported = useSyncExternalStore(noSubscribe, isSupported, () => true);
  const [rawStatus, setStatus] = useState<RecorderStatus>("checking");
  const status: RecorderStatus = supported ? rawStatus : "unsupported";
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(METER_BARS).fill(0));
  // Live pitch in semitones, one entry per sample, null when not a clear note (Siren only).
  const [pitches, setPitches] = useState<(number | null)[]>([]);
  const [hint, setHint] = useState<LevelHint>("ok");
  const [take, setTake] = useState<Take | null>(null);
  const [error, setError] = useState("");

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const startedAtRef = useRef(0);
  const startedIsoRef = useRef("");
  const promptIdRef = useRef<string | null>(null);
  const visitRef = useRef(0); // goes up each time the screen goes away

  // Before the first tap: is the mic already blocked? Not every browser can answer this
  // (older Safari throws), and then we find out when recording starts.
  useEffect(() => {
    if (!isSupported()) return;
    let cancelled = false;
    let perm: PermissionStatus | null = null;
    const apply = () => {
      if (cancelled || !perm) return;
      setStatus((s) =>
        perm!.state === "denied"
          ? s === "recording" || s === "stopped"
            ? s
            : "blocked"
          : s === "blocked" || s === "checking"
            ? "ready"
            : s,
      );
    };
    (navigator.permissions
      ? navigator.permissions.query({ name: "microphone" as PermissionName })
      : Promise.reject(new Error("no Permissions API"))
    )
      .then((p) => {
        perm = p;
        apply();
        p.onchange = apply;
      })
      .catch(() => !cancelled && setStatus((s) => (s === "checking" ? "ready" : s)));
    return () => {
      cancelled = true;
      if (perm) perm.onchange = null;
    };
  }, []);

  const releaseMic = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
  }, []);

  // Stop everything if the screen goes away mid-recording. Next keeps the screen alive (hidden)
  // for when you come back, so it also goes back to the start: otherwise it would still say
  // "recording", with nothing to stop. A finished take stays.
  useEffect(
    () => () => {
      visitRef.current += 1;
      const r = recorderRef.current;
      if (r && r.state !== "inactive") {
        r.ondataavailable = null;
        r.onstop = null;
        r.stop();
        setElapsed(0);
        setLevels(Array(METER_BARS).fill(0));
      }
      releaseMic();
      setStatus((s) => (s === "recording" || s === "starting" ? "ready" : s));
    },
    [releaseMic],
  );

  const stop = useCallback(() => {
    const r = recorderRef.current;
    if (r && r.state !== "inactive") r.stop(); // onstop builds the Take
  }, []);

  const start = useCallback(
    async (promptId: string | null) => {
      if (!isSupported()) {
        setStatus("unsupported");
        return;
      }
      setError("");
      setTake(null);
      setStatus("starting");
      promptIdRef.current = promptId;
      const visit = visitRef.current;

      let stream: MediaStream;
      try {
        // Auto gain off so the volume variety we score is the speaker's, not the phone's.
        // iPhone Safari may ignore this (plan 1.4, verify); the device is stored per recording.
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            autoGainControl: false,
            echoCancellation: false,
            noiseSuppression: false,
            channelCount: 1,
          },
        });
      } catch (e) {
        if (visit !== visitRef.current) return;
        const name = (e as DOMException)?.name;
        if (name === "NotAllowedError" || name === "SecurityError") setStatus("blocked");
        else {
          setStatus("error");
          setError(
            name === "NotFoundError"
              ? "No microphone found. Plug one in and try again."
              : "The microphone couldn't start. Try again.",
          );
        }
        return;
      }
      // Left while the phone was asking for the mic: don't record a screen nobody sees.
      if (visit !== visitRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      // Level meter. The AudioContext is created inside the tap so iPhone Safari lets it run.
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") await ctx.resume().catch(() => {});
      if (visit !== visitRef.current) return; // left just now: the mic is already released
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);

      const mimeType = pickMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      } catch {
        releaseMic();
        setStatus("error");
        setError("This browser can't record audio. Try Chrome or Safari.");
        return;
      }
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const durationS = (performance.now() - startedAtRef.current) / 1000;
        releaseMic();
        const type = recorder.mimeType || mimeType || "audio/webm";
        setElapsed(durationS);
        setTake({
          id: crypto.randomUUID(),
          blob: new Blob(chunks, { type }),
          mimeType: type,
          durationS: Math.round(durationS * 10) / 10,
          promptId: promptIdRef.current,
          recordedAt: startedIsoRef.current,
        });
        setStatus("stopped");
      };
      recorder.onerror = () => {
        releaseMic();
        setStatus("error");
        setError("Recording stopped unexpectedly. Try again.");
      };

      // Timeslice so a long take is collected in pieces rather than one big buffer at the end.
      recorder.start(1000);
      startedAtRef.current = performance.now();
      startedIsoRef.current = new Date().toISOString();
      setElapsed(0);
      setPitches([]);
      setLevels(Array(METER_BARS).fill(0));
      setHint("ok");
      setStatus("recording");

      let lastSample = 0;
      let lastLoud = performance.now();
      let lastClip = 0;
      const tick = (now: number) => {
        const secs = (now - startedAtRef.current) / 1000;
        if (secs >= maxSeconds) {
          recorder.stop();
          return;
        }
        if (now - lastSample >= SAMPLE_MS) {
          lastSample = now;
          analyser.getFloatTimeDomainData(buf);
          let sum = 0;
          let peak = 0;
          for (const v of buf) {
            sum += v * v;
            const a = Math.abs(v);
            if (a > peak) peak = a;
          }
          const dbfs = 20 * Math.log10(Math.sqrt(sum / buf.length) || 1e-8);
          if (peak >= CLIP_LEVEL) lastClip = now;
          if (dbfs > QUIET_DBFS) lastLoud = now;
          setLevels((prev) => [...prev.slice(1), toMeter(dbfs)]);
          if (pitch) {
            const hz = pitchOf(buf, ctx.sampleRate);
            setPitches((prev) => [...prev, hz ? semitones(hz) : null]);
          }
          setElapsed(secs);
          setHint(
            now - lastClip < 1500 ? "loud" : now - lastLoud > QUIET_AFTER_MS ? "quiet" : "ok",
          );
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [releaseMic, pitch, maxSeconds],
  );

  /** Back to the ready state, dropping the last take (Re-record). */
  const reset = useCallback(() => {
    setTake(null);
    setElapsed(0);
    setPitches([]);
    setLevels(Array(METER_BARS).fill(0));
    setHint("ok");
    setStatus("ready");
  }, []);

  return { status, elapsed, levels, pitches, hint, take, error, start, stop, reset };
}
