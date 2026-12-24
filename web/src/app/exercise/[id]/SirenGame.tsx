import { RecordButton } from "@/components/ui/RecordButton";
import type { ExerciseRow } from "@/lib/exercise/model";
import { playRings, RINGS } from "@/lib/game/rings";
import { formatShort } from "@/lib/recorder/take";
import { Board, GameScreen, Stat } from "./GameBoard";

// The board's own units: 350 across, your lowest note at 300, 18 a semitone (less for a very wide
// siren, so it always fits), and the line moving left at 20 a second from the dot at 240.
const DOT_X = 240;
const STEP = 1.4;
const TOP = 84;

/** The Siren while it records: glide your pitch line through five rings (#136). */
export function SirenGame({ exercise, pitches, elapsed, live, onStop }: { exercise: ExerciseRow; pitches: (number | null)[]; elapsed: number; live: boolean; onStop: () => void }) {
  const { base, caught, range } = playRings(pitches);
  const low = base ?? pitches.find((p) => p != null) ?? 0;
  const high = pitches.reduce<number>((m, p) => (p == null ? m : Math.max(m, p - low)), 0);
  const perSt = Math.min(18, (300 - TOP) / Math.max(1, high));
  const yOf = (st: number) => Math.min(392, 300 - st * perSt);
  const x = (i: number) => DOT_X - (pitches.length - 1 - i) * STEP;
  // The line, broken where there was no clear note.
  let line = "";
  let pen = false;
  for (let i = Math.max(0, pitches.length - 260); i < pitches.length; i++) {
    const p = pitches[i];
    if (p != null) line += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${yOf(p - low).toFixed(1)}`;
    pen = p != null;
  }
  const now = pitches.at(-1);
  const done = caught.length === RINGS.length;
  return (
    <GameScreen exercise={exercise} title={exercise.title} line="Up through the ring, down through the next. Smooth like honey.">
      <Board className="mt-3.5 max-h-[400px] min-h-[240px] flex-1">
        <div className="absolute inset-x-3.5 top-3.5 z-10 flex justify-between">
          <Stat label="Rings">
            {caught.length} / {RINGS.length}
          </Stat>
          <Stat label="Range">{range == null ? "–" : `${range.toFixed(1)} st`}</Stat>
          <Stat label="Time">{formatShort(elapsed)}</Stat>
        </div>
        <svg viewBox="0 0 350 400" className="absolute inset-0 size-full overflow-visible" role="img" aria-label={`Your pitch line has passed ${caught.length} of ${RINGS.length} rings`}>
          {[100, 140, 180, 220, 260, 300, 340, 380].map((y) => (
            <line key={y} x1="-300" x2="650" y1={y} y2={y} stroke="white" strokeOpacity="0.06" />
          ))}
          {caught.map((c, i) => (
            <g key={i} transform={`translate(${x(c.at)} ${yOf(c.pitch - low)})`}>
              <ellipse rx="13" ry="22" fill="none" className="stroke-gold" strokeWidth="3.5" />
              <circle cx="16" cy="-24" r="9" className="fill-gold" />
              <path d="M12 -24 l3 3 5 -6" className="stroke-room-deep" strokeWidth="2" fill="none" strokeLinecap="round" />
            </g>
          ))}
          {RINGS.slice(caught.length, caught.length + 2).map((st, k) => (
            <ellipse key={caught.length + k} cx={DOT_X + 24 + k * 60} cy={yOf(st)} rx="13" ry="22" fill="none" className="stroke-footlight" strokeOpacity={k ? 0.45 : 0.9} strokeWidth="2.5" />
          ))}
          <path d={line} fill="none" className="stroke-footlight" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" opacity="0.18" />
          <path d={line} fill="none" className="stroke-cream" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          {now != null && (
            <g transform={`translate(${DOT_X} ${yOf(now - low)})`} className="fill-cream">
              <circle r="16" opacity="0.2" />
              <circle r="8" />
            </g>
          )}
          <g className="fill-cream text-[10px]" opacity="0.75">
            <text x="10" y="90">HIGH</text>
            <text x="10" y="390">LOW</text>
          </g>
        </svg>
      </Board>
      <div className="flex flex-col items-center gap-3.5 pt-5 [@media(max-height:680px)]:pt-4">
        <RecordButton size={76} state={live ? "recording" : "disabled"} onClick={onStop} />
        <p className="text-center text-[12.5px] leading-[1.3] text-ink-2" aria-live="polite">
          {!live
            ? "Allow the microphone to start"
            : !done
              ? "Recording · keep gliding"
              : (range ?? 0) >= 10
                ? "All five rings. Finish your glide, then stop"
                : "All five rings. Glide a little wider: 10 semitones passes"}
        </p>
      </div>
    </GameScreen>
  );
}
