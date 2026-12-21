"use client";

import { formatShort } from "@/lib/recorder/take";

// The applause while a Performance is scored (#95, design Perf-6 "What a set." and Perf-7
// "Bravo."). Drawn over the speaker's view: the house on its feet (house-cheer.svg), gold
// ripples from the spotlight, confetti rising from the stage, the line, and the scoring checklist
// in a glass card. Under reduced motion the confetti and ripples are gone and the house stands
// still (the drawing's own rule): the line and the checklist stay.

export const SCORE_STEPS = ["Rate", "Pause", "Melody", "Volume", "Tonality"] as const;

// From the design, in its 390 by 844 frame: left, top, width, height, round, colour, seconds,
// delay. Placed from the bottom of the screen, where the stage is, so they rise off its edge.
const CONFETTI: [number, number, number, number, 0 | 1, string, number, number][] = [
  [103, 540, 4.5, 4.5, 1, "#E5533F", 3.8, -2.4],
  [338, 523, 5.2, 9.4, 0, "#FFE2A8", 3.5, -3.3],
  [187, 561, 3.6, 6.5, 0, "#FFE2A8", 3.6, -3.0],
  [255, 434, 6.0, 6.0, 1, "#E5533F", 4.2, -3.3],
  [114, 551, 6.7, 12.0, 0, "#F4B97C", 4.4, -1.6],
  [300, 518, 6.7, 6.7, 1, "#FFFFFF", 2.9, -0.9],
  [358, 516, 5.5, 5.5, 1, "#FFFFFF", 4.3, -2.3],
  [207, 510, 3.9, 7.1, 0, "#FFFFFF", 4.5, -3.4],
  [367, 568, 3.7, 6.6, 0, "#FFFFFF", 4.4, -2.3],
  [270, 466, 6.3, 6.3, 1, "#E5533F", 2.8, -1.9],
  [244, 526, 4.4, 4.4, 1, "#FFC83D", 2.9, -1.2],
  [289, 612, 3.2, 5.7, 0, "#E5533F", 3.4, -2.3],
  [213, 623, 4.1, 7.4, 0, "#FFE2A8", 3.2, -0.3],
  [230, 427, 3.8, 3.8, 1, "#F4B97C", 3.1, -2.8],
  [363, 495, 4.4, 8.0, 0, "#FFE2A8", 3.4, -1.8],
  [202, 562, 5.4, 5.4, 1, "#E5533F", 4.5, -3.2],
  [115, 560, 5.9, 5.9, 1, "#FFFFFF", 3.1, -1.2],
  [139, 593, 6.9, 6.9, 1, "#FFFFFF", 3.8, -2.5],
  [41, 558, 4.9, 8.8, 0, "#FFFFFF", 3.2, -2.0],
  [226, 630, 3.1, 3.1, 1, "#FFFFFF", 3.5, -2.4],
  [132, 500, 4.3, 7.7, 0, "#FFFFFF", 3.1, -3.1],
  [57, 599, 6.9, 6.9, 1, "#FFE2A8", 3.0, -3.2],
  [104, 461, 4.7, 4.7, 1, "#FFC83D", 3.2, -1.3],
  [312, 516, 6.4, 6.4, 1, "#FFE2A8", 4.1, -0.9],
  [219, 480, 6.1, 6.1, 1, "#FFC83D", 3.0, -3.2],
  [313, 460, 4.1, 7.4, 0, "#FFC83D", 3.3, -0.5],
  [122, 595, 4.1, 7.4, 0, "#FFFFFF", 3.2, -2.3],
  [32, 511, 3.8, 6.8, 0, "#F4B97C", 4.4, -3.9],
  [172, 629, 6.7, 6.7, 1, "#FFE2A8", 3.5, -3.0],
  [282, 632, 5.2, 9.3, 0, "#FFE2A8", 4.3, -3.9],
  [62, 474, 3.1, 5.7, 0, "#E5533F", 4.4, -3.6],
  [222, 423, 6.0, 6.0, 1, "#FFE2A8", 3.1, -0.1],
  [208, 432, 6.7, 6.7, 1, "#FFC83D", 3.1, -3.4],
  [187, 592, 4.4, 4.4, 1, "#FFE2A8", 4.4, -0.5],
];

const GLASS = "border border-white/[0.18] bg-white/10 backdrop-blur-[16px]";

export function Applause({
  height,
  width,
  seconds,
  done,
  scored,
  overall,
  slow,
  onStopWaiting,
}: {
  height: number;
  width: number;
  seconds: number; // the set's length
  done: number; // scoring steps ticked off, 0 to 5
  scored: boolean; // the scores are back: "Bravo."
  overall: number | null;
  slow: boolean; // scoring is taking longer than usual
  onStopWaiting?: () => void;
}) {
  // Under 3 minutes it's the same moment, a little calmer: half the confetti, a gentler line.
  const calm = seconds < 180;
  const pieces = calm ? CONFETTI.filter((_, i) => i % 2 === 0) : CONFETTI;
  const scale = width / 390;
  // The line sits at 248 px on a tall phone; on a short one it moves up to stay clear of the mic
  // (whose top is 396 px from the bottom), and the ripples move with it.
  const textTop = Math.max(96, Math.min(248, height - 396 - 126));
  const eyebrow = scored ? "Standing ovation" : `${formatShort(seconds)} on stage`;
  const title = scored ? "Bravo." : calm ? "Nice set." : "What a set.";
  const line = scored
    ? overall != null
      ? `Overall ${overall.toFixed(1)} / 10. Your notes are on the Dashboard.`
      : "Your notes are on the Dashboard."
    : calm
      ? "Short and steady. The room liked it."
      : "The room is on its feet.";

  return (
    <>
      {[0, -0.93, -1.86].map((delay) => (
        <span
          key={delay}
          aria-hidden="true"
          className="applause-motion absolute left-1/2 z-[6] size-[220px] rounded-full border border-[rgba(255,200,61,0.5)]"
          style={{ top: textTop + 132, animation: `applause-ripple 2.8s ease-out infinite`, animationDelay: `${delay}s`, transform: "translate(-50%,-50%)" }}
        />
      ))}
      {pieces.map(([left, top, w, h, round, colour, s, delay]) => (
        <span
          key={`${left}-${top}`}
          aria-hidden="true"
          className="applause-motion absolute z-[6] opacity-0"
          style={{
            left: left * scale,
            top: height - 844 + top,
            width: w,
            height: h,
            borderRadius: round ? "50%" : 2,
            background: colour,
            animation: `applause-rise ${s}s ease-out infinite`,
            animationDelay: `${delay}s`,
          }}
        />
      ))}

      <div role="status" className="absolute inset-x-0 z-[8] px-6 text-center" style={{ top: textTop }}>
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.16em] text-[#FFC83D]">{eyebrow}</p>
        <p className="pt-3 font-voice text-[52px] italic leading-none text-[#FFF7EE] [text-shadow:0_4px_30px_rgba(255,180,90,0.45)]">{title}</p>
        <p className="pt-2.5 text-[15px] leading-[1.45] text-[#FFF7EE]/70">{line}</p>
      </div>

      <div className={`${GLASS} absolute inset-x-6 bottom-10 z-[8] flex flex-col gap-3 rounded-[18px] px-[18px] py-4 text-[#FFF7EE]`}>
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium leading-none">{scored ? "Scored. Your notes are ready." : "Scoring your set"}</span>
          <span className="tabular text-xs leading-none text-[#FFF7EE]/70">
            {done} of {SCORE_STEPS.length}
          </span>
        </div>
        <div className="h-[3px] overflow-hidden rounded-sm bg-white/[0.18]">
          <div
            className="h-full bg-[#FFC83D] transition-[width] duration-700 ease-out motion-reduce:transition-none"
            style={{ width: `${scored ? 100 : Math.max(12, (done / SCORE_STEPS.length) * 100)}%` }}
          />
        </div>
        <ul className="flex flex-wrap gap-x-3.5 gap-y-2" aria-label="Scores being worked out">
          {SCORE_STEPS.map((name, i) => {
            const state = i < done ? "done" : i === done && !scored ? "working" : "waiting";
            return (
              <li key={name} className={`inline-flex items-center gap-1.5 text-xs font-medium leading-none ${state === "waiting" ? "text-[#FFF7EE]/70" : ""}`}>
                <Dot state={state} />
                {name}
                <span className="sr-only">{state === "done" ? ", done" : state === "working" ? ", working" : ""}</span>
              </li>
            );
          })}
        </ul>
        {slow && !scored && (
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.18] pt-3 text-xs leading-[1.4] text-[#FFF7EE]/70">
            <span>Taking longer than usual. Still on it.</span>
            {onStopWaiting && (
              <button type="button" onClick={onStopWaiting} className="-my-3 min-h-11 shrink-0 font-medium text-[#FFF7EE] underline underline-offset-2">
                Stop waiting
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function Dot({ state }: { state: "done" | "working" | "waiting" }) {
  if (state === "done")
    return (
      <span aria-hidden="true" className="inline-flex size-3.5 items-center justify-center rounded-full bg-[#FFC83D]">
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#1C1A20" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    );
  if (state === "working")
    return <span aria-hidden="true" className="size-3 rounded-full border-[1.6px] border-[#FFC83D] border-r-transparent motion-safe:animate-spin" />;
  return <span aria-hidden="true" className="size-3 rounded-full border border-white/35" />;
}
