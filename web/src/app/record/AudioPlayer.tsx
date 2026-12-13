"use client";

import { useEffect, useRef, useState } from "react";
import { extensionFor, formatShort, type PlayableAudio } from "@/lib/recorder/take";

// Play / pause, scrub bar, duration, "Save a copy" (ui-spec: Audio player).
// Plays a take straight after recording, or a recording loaded back from this device.
export function AudioPlayer({ take }: { take: PlayableAudio }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  // Chrome's webm recordings have no duration in their header, so trust the recorder's clock.
  const duration = take.durationS;

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const url = URL.createObjectURL(take.blob);
    a.src = url;
    // Without a header duration, Chrome can't seek a webm file until it has scanned to the end.
    // Jumping far ahead once makes it work out the length; then go back to the start.
    const onMeta = () => {
      if (a.duration === Infinity || Number.isNaN(a.duration)) {
        const back = () => {
          a.removeEventListener("durationchange", back);
          a.currentTime = 0;
        };
        a.addEventListener("durationchange", back);
        a.currentTime = 1e7;
      }
    };
    const onTime = () => setCurrent(Math.min(a.currentTime, duration));
    const onEnd = () => {
      setPlaying(false);
      setCurrent(0);
      a.currentTime = 0;
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnd);
    a.addEventListener("pause", onPause);
    a.addEventListener("play", onPlay);
    return () => {
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("ended", onEnd);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("play", onPlay);
      a.pause();
      a.removeAttribute("src");
      a.load();
      URL.revokeObjectURL(url);
    };
  }, [take.blob, duration]);

  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => setPlaying(false));
    else a.pause();
  }

  // "Save a copy": the share sheet where the browser can share files (iPhone → Save to Files),
  // otherwise a normal download (laptops). Plan 1.3a.
  async function saveCopy() {
    // iPhone records into an MP4 container. Shared as "audio/mp4", iOS treats the file as a
    // video (video apps in the sheet, saved like a clip), so label .m4a files as audio.
    const ext = extensionFor(take.mimeType);
    const type = ext === "m4a" ? "audio/x-m4a" : take.mimeType.split(";")[0];
    const file = new File([take.blob], fileName, { type });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Mic Drop recording" });
        return;
      } catch (e) {
        if ((e as DOMException)?.name === "AbortError") return; // closed the sheet
      }
    }
    const url = URL.createObjectURL(take.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  function seek(seconds: number) {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = seconds;
    setCurrent(seconds);
  }

  const pct = duration > 0 ? (current / duration) * 100 : 0;
  const fileName = `mic-drop-${take.recordedAt.slice(0, 16).replace(/[:T]/g, "-")}.${extensionFor(take.mimeType)}`;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
      <audio ref={audioRef} preload="metadata" />
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
          className="flex size-11 flex-none items-center justify-center rounded-full bg-ink text-white"
        >
          {playing ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="4.5" width="4" height="15" rx="1" />
              <rect x="14" y="4.5" width="4" height="15" rx="1" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" aria-hidden="true">
              <path d="M7 4.5v15l12.5-7.5z" />
            </svg>
          )}
        </button>
        <div className="flex flex-1 flex-col gap-2">
          <div className="relative h-4">
            <div className="absolute inset-x-0 top-1.5 h-1 rounded-sm bg-off" />
            <div className="absolute top-1.5 left-0 h-1 rounded-sm bg-ink" style={{ width: `${pct}%` }} />
            <div
              className="absolute top-px size-3.5 rounded-full border-[1.5px] border-ink bg-card"
              style={{ left: `calc(${pct}% - 7px)` }}
              aria-hidden="true"
            />
            <input
              type="range"
              min={0}
              max={duration}
              step={0.1}
              value={current}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Position"
              aria-valuetext={`${formatShort(current)} of ${formatShort(duration)}`}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
          <div className="tabular flex justify-between text-xs leading-none text-ink-2">
            <span>{formatShort(current)}</span>
            <span>{formatShort(duration)}</span>
          </div>
        </div>
      </div>
      <button
          type="button"
          onClick={saveCopy}
          className="inline-flex h-6 items-center gap-1.5 self-start text-[13px] font-medium underline underline-offset-[3px]"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14" />
          </svg>
          Save a copy
        </button>
    </div>
  );
}
