"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const RATE = 0.8; // a little slower than talking, so each sound can be heard
const START_WITHIN_MS = 5000; // some phones never start and never say why
const MS_PER_LETTER = 150; // about twice as long as a sentence takes: past that, the voice has died

type Saying = { state: "idle" | "waiting" | "failed" } | { state: "speaking"; from: number; to: number }; // the word being said

const noSubscribe = () => () => {};

/** An Indian English voice if the phone has one (the twisters are full of Indian names), then any English one. */
function pickVoice(): SpeechSynthesisVoice | null {
  const all = speechSynthesis.getVoices();
  const lang = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  const indian = all.filter((v) => lang(v) === "en-in");
  return indian.find((v) => v.localService) ?? indian[0] ?? all.find((v) => v.default && lang(v).startsWith("en")) ?? all.find((v) => lang(v).startsWith("en")) ?? null;
}

/**
 * Says a text aloud in the phone's own voice, and tells which word it's on (not every voice does).
 * Nothing is downloaded or sent by us. It stops when the screen goes away.
 */
export function useSay(text: string) {
  const supported = useSyncExternalStore(noSubscribe, () => "speechSynthesis" in window, () => true);
  const [saying, setSaying] = useState<Saying>({ state: "idle" });
  const run = useRef(0); // goes up with each start and stop, so a stopped run can't change anything
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queue = useRef<SpeechSynthesisUtterance[]>([]); // kept here, or Chrome can drop one halfway

  const stop = useCallback(() => {
    run.current += 1;
    clearTimeout(timer.current);
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    setSaying({ state: "idle" });
  }, []);

  useEffect(() => {
    if ("speechSynthesis" in window) speechSynthesis.getVoices(); // Chrome loads its voices on the first ask
    return stop;
  }, [stop]);

  /** Call from a tap: iPhones only speak after one. */
  const say = useCallback(() => {
    stop();
    const mine = run.current;
    const fail = () => {
      if (mine !== run.current) return;
      stop();
      setSaying({ state: "failed" });
    };
    setSaying({ state: "waiting" });
    timer.current = setTimeout(fail, START_WITHIN_MS);
    const voice = pickVoice();
    // A sentence at a time: Chrome goes quiet about 15 seconds into a long one.
    const parts = [...text.matchAll(/[^.?!]+[.?!]*\s*/g)];
    queue.current = parts.map((part, i) => {
      const u = new SpeechSynthesisUtterance(part[0]);
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? "en-IN";
      u.rate = RATE;
      u.onstart = () => {
        if (mine !== run.current) return;
        clearTimeout(timer.current);
        timer.current = setTimeout(fail, START_WITHIN_MS + part[0].length * MS_PER_LETTER);
        setSaying({ state: "speaking", from: 0, to: 0 });
      };
      u.onboundary = (e) => {
        if (mine !== run.current || e.name === "sentence") return;
        const from = part.index + e.charIndex;
        const word = /^\S+/.exec(text.slice(from));
        if (word) setSaying({ state: "speaking", from, to: from + word[0].length });
      };
      u.onerror = fail;
      if (i === parts.length - 1)
        u.onend = () => {
          if (mine === run.current) stop();
        };
      return u;
    });
    for (const u of queue.current) speechSynthesis.speak(u);
  }, [stop, text]);

  return { supported, saying, say, stop };
}
