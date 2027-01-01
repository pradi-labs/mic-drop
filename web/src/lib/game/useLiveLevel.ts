"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type LevelStatus = "idle" | "starting" | "live" | "blocked" | "error";

/**
 * The microphone's loudness right now, in dBFS, for games (plan 1.5a): nothing is recorded or
 * sent anywhere. Same settings as the recorder (auto gain off, which iPhone Safari may ignore).
 *
 * `read()` is cheap and meant for every animation frame, so it doesn't go through React state.
 * With `simulate`, the dev preview has no mic: holding the pointer down (or Space) is your loud
 * voice, holding N your normal voice, and letting go your soft voice.
 */
export function useLiveLevel({ simulate = false }: { simulate?: boolean } = {}) {
  const [status, setStatus] = useState<LevelStatus>("idle");
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bufRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const visitRef = useRef(0); // goes up each time the screen goes away
  const simRef = useRef<"soft" | "normal" | "loud">("soft");

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    analyserRef.current = null;
  }, []);

  // The screen went away: let the mic go, and forget a start that's still waiting for it.
  useEffect(
    () => () => {
      visitRef.current += 1;
      stop();
      setStatus((s) => (s === "starting" || s === "live" ? "idle" : s));
    },
    [stop],
  );

  useEffect(() => {
    if (!simulate) return;
    const down = (e: Event) => {
      if (!(e instanceof KeyboardEvent)) simRef.current = "loud";
      else if (e.code === "Space") simRef.current = "loud";
      else if (e.code === "KeyN") simRef.current = "normal";
    };
    const up = (e: Event) => {
      if (!(e instanceof KeyboardEvent) || e.code === "Space" || e.code === "KeyN") simRef.current = "soft";
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [simulate]);

  /** Call from a tap, so iPhone Safari lets the audio run. */
  const start = useCallback(async () => {
    if (simulate) {
      setStatus("live");
      return true;
    }
    if (analyserRef.current) return true;
    setStatus("starting");
    const visit = visitRef.current;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { autoGainControl: false, echoCancellation: false, noiseSuppression: false, channelCount: 1 },
      });
    } catch (e) {
      if (visit !== visitRef.current) return false;
      const name = (e as DOMException)?.name;
      setStatus(name === "NotAllowedError" || name === "SecurityError" ? "blocked" : "error");
      return false;
    }
    if (visit !== visitRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    streamRef.current = stream;
    const Ctx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    ctxRef.current = ctx;
    if (ctx.state === "suspended") await ctx.resume().catch(() => {});
    if (visit !== visitRef.current) return false;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024; // about 21 ms at 48 kHz: quick enough to steer by
    ctx.createMediaStreamSource(stream).connect(analyser);
    analyserRef.current = analyser;
    bufRef.current = new Float32Array(analyser.fftSize);
    setStatus("live");
    return true;
  }, [simulate]);

  const read = useCallback((): number => {
    if (simulate) {
      // A voice that flutters a little on each syllable, with a short gap between words at the
      // room's level, like the real thing.
      const now = performance.now();
      if (now % 450 > 360) return -58;
      const flutter = Math.sin(now / 45) * 2;
      return { soft: -36, normal: -28, loud: -20 }[simRef.current] + flutter;
    }
    const analyser = analyserRef.current;
    const buf = bufRef.current;
    if (!analyser || !buf) return -90;
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    return 20 * Math.log10(Math.sqrt(sum / buf.length) || 1e-8);
  }, [simulate]);

  return { status, start, stop, read };
}
