"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { StreakMoment } from "@/components/StreakMoment";
import { MicIcon } from "@/components/MicIcon";
import { MicBlocked } from "@/app/record/RecordScreen";
import {
  type Beat,
  type Calibration,
  courseFor,
  type Demo,
  DEMO_CAL,
  DEMOS,
  demoVoice,
  Flight,
  type Gate,
  loudMark,
  LOUD_Y,
  levelOf,
  MIN_ABOVE_ROOM_DB,
  MIN_SPREAD_DB,
  passMark,
  roomOf,
  PASS_SHARE,
  SCRIPTS,
  SOFT_Y,
  summary,
} from "@/lib/game/flight";
import { useLiveLevel } from "@/lib/game/useLiveLevel";
import { TRIES_PER_DAY } from "@/lib/stage/model";
import { ExerciseBack } from "./ExerciseBack";

/** What the round sends home: saved as an exercise session (passed counts for the streak). */
export type FlightOutcome = {
  passed: boolean;
  cleared: number;
  gates: number;
  loud_cleared: number;
  loud_needed: number;
  summary: string;
  quiet_db: number;
  loud_db: number;
  room_db: number | null;
};

type Phase =
  | { name: "intro" }
  | { name: "soft" | "loud"; endsAt: number }
  | { name: "flat"; spread: number }
  | { name: "noisy"; above: number }
  | { name: "unheard" }
  | { name: "countdown"; endsAt: number; cal: Calibration; course: Gate[] }
  | { name: "play"; cal: Calibration; course: Gate[] }
  | { name: "result"; outcome: FlightOutcome };

const CALIBRATE_S = 3;
const button = "flex h-[52px] w-full items-center justify-center gap-2 rounded-full border px-[22px] text-[15px] font-medium";
const primary = `${button} border-ink bg-ink text-on-ink`;
const ghost = `${button} border-line-strong bg-card text-ink`;

/**
 * Spotlight Flight (plan 1.5a, "Volume flyer"): the Volume exercise as a game. A soft and a loud
 * line first, so the screen fits your voice and your phone; then about 80 seconds of reading a
 * short script aloud while the mark flies on your voice, one gap per phrase at the volume that
 * phrase wants. Clear 7 in 10 lines, and most punchlines, to pass. Nothing is recorded: the game only listens.
 */
export function SpotlightFlight({
  simulate = false,
  demo,
  save,
  streakDays = null,
  triesUsed = 0,
}: {
  simulate?: boolean;
  demo?: Demo; // dev preview: a demo player reads the script, right or with a mistake
  save?: (o: FlightOutcome) => Promise<boolean>;
  // Today's first pass: the streak it makes. A saved pass then shows the streak moment (#79).
  streakDays?: number | null;
  // Rounds saved today before this visit: like the recorded exercises, 3 tries a day and none
  // after a pass. Without `save` (the previews) there's no limit.
  triesUsed?: number;
}) {
  const level = useLiveLevel({ simulate });
  const readLevel = level.read;
  const [phase, setPhase] = useState<Phase>({ name: "intro" });
  const samples = useRef<{ soft: number[]; loud: number[] }>({ soft: [], loud: [] });
  const [saved, setSaved] = useState<"saving" | "saved" | "failed" | null>(null);
  const [played, setPlayed] = useState(0); // rounds that count from this visit (saving or saved)

  // Leaving mid-round ends it: the mic is gone, so the round would play on without hearing you,
  // and could use a try. Coming back starts from the intro. A result stays.
  useEffect(
    () => () =>
      setPhase((p) => (p.name === "soft" || p.name === "loud" || p.name === "countdown" || p.name === "play" ? { name: "intro" } : p)),
    [],
  );

  const begin = useCallback(async () => {
    setSaved(null);
    if (demo) {
      setPhase({ name: "countdown", endsAt: performance.now() + 4000, cal: DEMO_CAL, course: courseFor(pickScript()) });
      return;
    }
    if (!(await level.start())) return;
    samples.current = { soft: [], loud: [] };
    setSaved(null);
    setPhase({ name: "soft", endsAt: performance.now() + CALIBRATE_S * 1000 });
  }, [level, demo]);

  // Calibration: listen for 3 s at each level, then check the two are far enough apart.
  useEffect(() => {
    if (phase.name !== "soft" && phase.name !== "loud") return;
    const name = phase.name;
    let raf = 0;
    const tick = () => {
      samples.current[name].push(readLevel());
      if (performance.now() < phase.endsAt) {
        raf = requestAnimationFrame(tick);
        return;
      }
      if (name === "soft") {
        setPhase({ name: "loud", endsAt: performance.now() + CALIBRATE_S * 1000 });
        return;
      }
      const quiet = levelOf(samples.current.soft);
      const loud = levelOf(samples.current.loud);
      const room = roomOf(samples.current.soft);
      if (quiet == null || loud == null) setPhase({ name: "unheard" });
      else if (loud - quiet < MIN_SPREAD_DB) setPhase({ name: "flat", spread: Math.max(0, loud - quiet) });
      else if (room != null && quiet - room < MIN_ABOVE_ROOM_DB) setPhase({ name: "noisy", above: Math.max(0, quiet - room) });
      else
        setPhase({
          name: "countdown",
          endsAt: performance.now() + 4000,
          cal: { quiet, loud, room: room ?? undefined },
          course: courseFor(pickScript()),
        });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, readLevel]);

  useEffect(() => {
    if (phase.name !== "countdown") return;
    const t = setTimeout(
      () => setPhase({ name: "play", cal: phase.cal, course: phase.course }),
      phase.endsAt - performance.now(),
    );
    return () => clearTimeout(t);
  }, [phase]);

  const finish = useCallback(
    async (flight: Flight) => {
      level.stop();
      const outcome: FlightOutcome = {
        passed: flight.passed,
        cleared: flight.cleared,
        gates: flight.course.length,
        loud_cleared: flight.loudCleared,
        loud_needed: loudMark(flight.course),
        summary: summary(flight.cleared, flight.course.length),
        quiet_db: Math.round(flight.cal.quiet * 10) / 10,
        loud_db: Math.round(flight.cal.loud * 10) / 10,
        room_db: flight.cal.room == null ? null : Math.round(flight.cal.room * 10) / 10,
      };
      setPhase({ name: "result", outcome });
      if (save) {
        setSaved("saving");
        setPlayed((n) => n + 1);
        const ok = await save(outcome);
        setSaved(ok ? "saved" : "failed");
        if (!ok) setPlayed((n) => n - 1); // an unsaved round isn't a try
      }
    },
    [level, save],
  );

  // A demo starts by itself, once.
  const demoStarted = useRef(false);
  useEffect(() => {
    if (!demo || demoStarted.current) return;
    const t = setTimeout(() => {
      demoStarted.current = true;
      begin();
    }, 300);
    return () => clearTimeout(t);
  }, [demo, begin]);

  if (level.status === "blocked") return <MicBlocked />;

  switch (phase.name) {
    case "intro":
      return (
        <Screen>
          <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">Volume · game</p>
          <h1 className="mt-3 font-display text-[28px] font-medium leading-[1.1] tracking-[-0.01em]">Spotlight Flight</h1>
          <p className="mt-3 text-[15px] leading-normal text-ink-2">
            Read a short script aloud and fly the mic on your voice. Louder lifts it, softer lowers it, and if you go quiet it sinks.
          </p>
          <ol className="mt-6 flex flex-col gap-3 text-[15px] leading-[1.4]">
            <Step n={1}>Say “one, two, three” softly, then loudly, so the game learns your voice.</Step>
            <Step n={2}>
              Read each line as it comes up. <Loud>CAPITAL</Loud> words go high and loud, quiet asides go low.
            </Step>
            <Step n={3}>It’s a short story, about 80 seconds. Pause whenever you like, the mic waits for you. Hold every line to the last word. To pass, clear 7 in 10 lines, including two thirds of the punchlines.</Step>
          </ol>
          <div className="flex-1" />
          {level.status === "error" && (
            <p className="mb-3 text-sm text-coral-text">The microphone couldn’t start. Try again.</p>
          )}
          <button type="button" onClick={begin} className={primary} disabled={level.status === "starting"}>
            <MicIcon size={20} />
            Start
          </button>
          {simulate && (
            <div className="mt-4 flex flex-col gap-2 text-center text-xs text-ink-2">
              <p>Preview: hold the screen or Space for your loud voice, N for normal.</p>
              <p>
                Or watch a demo:{" "}
                {(Object.keys(DEMOS) as Demo[]).map((d, i) => (
                  <span key={d}>
                    {i > 0 && " · "}
                    <a href={`?demo=${d}`} className="underline">
                      {d}
                    </a>
                  </span>
                ))}
              </p>
            </div>
          )}
        </Screen>
      );
    case "soft":
    case "loud":
      return (
        <Screen>
          <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
            Step {phase.name === "soft" ? 1 : 2} of 2
          </p>
          <h1 className="mt-3 font-display text-[28px] font-medium leading-[1.1]">
            {phase.name === "soft" ? "Softly: “one, two, three”" : "Now loud: “one, two, three!”"}
          </h1>
          <p className="mt-3 text-[15px] leading-normal text-ink-2">
            {phase.name === "soft"
              ? "Your quiet speaking voice, not a whisper."
              : "As if to the back row of a hall. Not a shout."}
          </p>
          <div className="flex flex-1 items-center justify-center">
            <LiveMeter read={level.read} />
          </div>
          <Countdown endsAt={phase.endsAt} />
        </Screen>
      );
    case "unheard":
    case "flat":
    case "noisy":
      return (
        <Screen>
          <h1 className="font-display text-[26px] font-medium leading-[1.15]">
            {phase.name === "unheard"
              ? "Couldn’t hear you"
              : phase.name === "noisy"
                ? "Too noisy here"
                : "Soft and loud came out the same"}
          </h1>
          <p className="mt-3 text-[15px] leading-normal text-ink-2">
            {phase.name === "unheard"
              ? "Check the mic isn’t covered and try again, a little closer."
              : phase.name === "noisy"
                ? `Your soft voice is only ${phase.above.toFixed(1)} dB above the room, and the game needs ${MIN_ABOVE_ROOM_DB} to tell your pauses from your words. Turn off a fan or move somewhere quieter, and try again.`
              : `Only ${phase.spread.toFixed(1)} dB apart, and the game needs ${MIN_SPREAD_DB}. Make the loud one louder. If it still happens, your phone is evening out the volume, so this game can’t work on it yet.`}
          </p>
          <div className="flex-1" />
          <div className="flex flex-col gap-3">
            <button type="button" onClick={begin} className={primary}>
              Try again
            </button>
            <Link href="/" className={ghost}>
              Back to Stage
            </Link>
          </div>
        </Screen>
      );
    case "countdown":
      return (
        <Screen>
          <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
            <Countdown endsAt={phase.endsAt} big />
            <div className="flex flex-col gap-2">
              <p className="text-[13px] text-ink-2">
                To pass: {passMark(phase.course)} of {phase.course.length} lines, including {loudMark(phase.course)} of the{" "}
                {phase.course.filter((g) => g.level === "loud").length} punchlines
              </p>
              <p className="mt-3 text-[13px] text-ink-2">Your first line</p>
              <p className="font-display text-[22px] font-medium leading-[1.25]">
                <Words beat={phase.course[0]} />
              </p>
            </div>
          </div>
        </Screen>
      );
    case "play":
      return (
        <Play
          cal={phase.cal}
          course={phase.course}
          read={level.read}
          voice={demo ? (t) => demoVoice(demo, phase.course, t) : undefined}
          banner={demo ? `Demo · ${DEMOS[demo]}` : undefined}
          onDone={finish}
        />
      );
    case "result": {
      const { outcome } = phase;
      const moment = outcome.passed && streakDays != null && !!save;
      // Only a saved round counts, so the moment waits for the save. A failed save gets the result.
      if (moment && saved === "saved") return <StreakMoment days={streakDays} />;
      if (moment && saved === "saving")
        return (
          <Screen>
            <p role="status" className="m-auto text-[15px] text-ink-2">
              Saving your round…
            </p>
          </Screen>
        );
      const triesLeft = save ? TRIES_PER_DAY - triesUsed - played : Infinity;
      const again = !(save && outcome.passed && saved !== "failed") && triesLeft > 0;
      return (
        <Screen>
          <span
            className={`flex size-14 items-center justify-center rounded-full ${outcome.passed ? "bg-up-tint" : "bg-off"}`}
            aria-hidden="true"
          >
            {outcome.passed ? (
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" className="stroke-up" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            ) : (
              <MicIcon size={26} />
            )}
          </span>
          <h1 className="mt-4 font-display text-[28px] font-medium leading-[1.1]">
            {outcome.passed ? "Passed. Mic’s hot." : "Not this time"}
          </h1>
          {demo && <p className="mt-2 text-[13px] font-medium text-ink-2">Demo · {DEMOS[demo]}</p>}
          <p className="mt-2 text-[15px] leading-normal text-ink-2">
            {outcome.summary} cleared, and {outcome.loud_cleared} of the punchlines.
            {outcome.passed
              ? ""
              : outcome.cleared < Math.ceil(outcome.gates * PASS_SHARE)
                ? ` You need ${Math.ceil(outcome.gates * PASS_SHARE)} lines. Go big on the capital words, keep the asides soft, and hold each line to the last word.`
                : ` You need ${outcome.loud_needed} punchlines. The capital words are the joke: hit them loud.`}
          </p>
          {saved === "saving" && <p className="mt-3 text-sm text-ink-2">Saving…</p>}
          {saved === "failed" && (
            <p className="mt-3 text-sm text-coral-text">Couldn’t save this round, so it won’t count for your streak yet.</p>
          )}
          <div className="flex-1" />
          <div className="flex flex-col gap-3">
            <Link href="/" className={outcome.passed || !again ? primary : ghost}>
              Done
            </Link>
            {again && (
              <button type="button" onClick={begin} className={outcome.passed ? ghost : primary}>
                Fly again
              </button>
            )}
            {!again && !outcome.passed && (
              <p role="note" className="text-center text-[13px] leading-normal text-ink-2">
                That’s {TRIES_PER_DAY} tries today. The streak picks up with tomorrow’s pass.
              </p>
            )}
          </div>
        </Screen>
      );
    }
  }
}

function pickScript() {
  return SCRIPTS[Math.floor(Math.random() * SCRIPTS.length)];
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      <header className="-mx-2.5 flex items-center">
        <ExerciseBack />
      </header>
      <div className="flex flex-1 flex-col pt-4">{children}</div>
    </main>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-off text-xs font-medium">{n}</span>
      <span>{children}</span>
    </li>
  );
}

function Countdown({ endsAt, big = false }: { endsAt: number; big?: boolean }) {
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((endsAt - performance.now()) / 1000)));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((endsAt - performance.now()) / 1000))), 100);
    return () => clearInterval(t);
  }, [endsAt]);
  return (
    <p
      className={`text-center font-display font-medium tabular-nums ${big ? "text-[64px] leading-none" : "text-[22px]"}`}
      aria-live="polite"
    >
      {big ? left || "Go" : `${left} s`}
    </p>
  );
}

/** A tall bar that moves with your voice, so the calibration shows it's listening. */
function LiveMeter({ read }: { read: () => number }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const db = read();
      const f = Math.min(1, Math.max(0, (db + 60) / 55));
      if (bar.current) bar.current.style.height = `${f * 100}%`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [read]);
  return (
    <div className="relative h-48 w-6 overflow-hidden rounded-full bg-off" role="img" aria-label="Your voice level">
      <div ref={bar} className="absolute inset-x-0 bottom-0 rounded-full bg-spotlight" />
    </div>
  );
}

const TAG = { soft: "Soft", normal: "Normal", loud: "Loud" } as const;

/** A line of the script, with the word to punch (in capitals) on a spotlight. */
function Words({ beat }: { beat: Beat }) {
  return (
    <>
      {beat.words.split(/(\b[A-Z]{2,}\b)/).map((part, i) => (i % 2 ? <Loud key={i}>{part}</Loud> : part))}
    </>
  );
}

function Loud({ children }: { children: React.ReactNode }) {
  return <span className="rounded-md bg-spotlight px-1 font-semibold">{children}</span>;
}

function Play({
  cal,
  course,
  read,
  voice,
  banner,
  onDone,
}: {
  cal: Calibration;
  course: Gate[];
  read: () => number;
  voice?: (time: number) => number; // a demo player instead of the mic
  banner?: string;
  onDone: (f: Flight) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState({ cleared: 0, gate: 0 });
  const doneRef = useRef(onDone);
  const voiceRef = useRef(voice);
  useEffect(() => {
    doneRef.current = onDone;
    voiceRef.current = voice;
  }, [onDone, voice]);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    const flight = new Flight(cal, course);
    let raf = 0;
    let last = performance.now();
    let shown = { cleared: -1, gate: -1 };
    let prevY = flight.y;
    const frame = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      flight.step(dt, voiceRef.current ? voiceRef.current(flight.time) : read());
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, flight, w, h, (flight.y - prevY) / Math.max(dt, 1e-3));
      prevY = flight.y;
      const next = { cleared: flight.cleared, gate: flight.current() };
      if (next.cleared !== shown.cleared || next.gate !== shown.gate) {
        shown = next;
        setHud(next);
      }
      if (flight.done) {
        doneRef.current(flight);
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [cal, course, read]);

  const g = course[hud.gate];
  const after = course[hud.gate + 1];
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      {banner && (
        <p className="mb-3 rounded-full bg-off px-3 py-1.5 text-center text-[12px] font-medium text-ink-2">{banner}</p>
      )}
      <header className="flex items-center justify-between">
        <span className="text-[13px] text-ink-2">
          Line {Math.min(hud.gate + 1, course.length)} of {course.length}
        </span>
        <span className="font-display text-base font-medium tabular-nums" aria-live="polite">
          {hud.cleared} cleared
        </span>
      </header>
      {/* The line to say now, big, with how loud; the next one underneath so you can read ahead. */}
      <div className="flex min-h-[112px] flex-col justify-center gap-1.5 py-3" data-level={g?.level ?? "done"} aria-live="polite">
        {g ? (
          <>
            <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">
              {TAG[g.level]}
              {g.end ? " · hold it to the last word" : ""}
            </p>
            <p className="font-display text-[24px] font-medium leading-[1.2]">
              <Words beat={g} />
            </p>
            {after && (
              <p className="text-[14px] leading-[1.3] text-ink-2">
                Next: {after.words}
              </p>
            )}
          </>
        ) : (
          <p className="font-display text-[24px] font-medium leading-[1.2]">Land it.</p>
        )}
      </div>
      <canvas
        ref={canvas}
        className="w-full flex-1 rounded-2xl border border-line bg-card"
        style={{ minHeight: 320 }}
        aria-label="The mic flies on your voice through the gaps"
      />
    </main>
  );
}

// Colours from tokens.css (canvas can't read Tailwind classes).
const INK = "#1C1A20";
const INK_2 = "#6B6670";
const LINE = "#ECE7DF";
const SPOTLIGHT = "#FFC83D";
const UP = "#08784E";
const CORAL = "#E5533F";

const VIEW_S = 4.5; // seconds of course on screen
const MARK_AT = 0.22; // the mark's place across the screen

function draw(ctx: CanvasRenderingContext2D, flight: Flight, w: number, h: number, vy: number) {
  const pad = 14;
  const top = pad;
  const bottom = h - pad;
  const Y = (f: number) => bottom - f * (bottom - top);
  const pps = w / VIEW_S;
  const X = (t: number) => w * MARK_AT + (t - flight.time) * pps;
  const course = flight.course;

  ctx.clearRect(0, 0, w, h);

  // Soft and loud guide lines.
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillStyle = INK_2;
  for (const [f, label] of [
    [SOFT_Y, "soft"],
    [(SOFT_Y + LOUD_Y) / 2, "normal"],
    [LOUD_Y, "loud"],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(0, Y(f));
    ctx.lineTo(w, Y(f));
    ctx.stroke();
    ctx.fillText(label, 6, Y(f) - 5);
  }
  ctx.setLineDash([]);

  // The gates: two pillars each, ink until passed, then green (cleared) or coral (missed).
  course.forEach((g, i) => {
    const x0 = X(g.at);
    const x1 = X(g.at + g.length);
    if (x1 < -20 || x0 > w + 20) return;
    const r = flight.results[i];
    ctx.fillStyle = r.cleared === true ? UP : r.cleared === false ? CORAL : INK;
    const gapTop = Y(g.center + g.size / 2);
    const gapBottom = Y(g.center - g.size / 2);
    roundRect(ctx, x0, -10, x1 - x0, gapTop + 10, 8);
    roundRect(ctx, x0, gapBottom, x1 - x0, h - gapBottom + 10, 8);
    // The phrase, written in its gap, so the words and the height arrive together.
    if (r.cleared === null) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, gapTop, x1 - x0, gapBottom - gapTop);
      ctx.clip();
      ctx.fillStyle = g.level === "loud" ? INK : INK_2;
      ctx.font = `${g.level === "loud" ? "600 " : ""}12px system-ui, sans-serif`;
      ctx.fillText(g.words, x0 + 8, gapTop + 18);
      ctx.restore();
    }
  });

  // The mark: the app's yellow square with the mic, tilted by how fast it's climbing.
  const size = 34;
  const cx = w * MARK_AT;
  const cy = Y(flight.y);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.max(-0.5, Math.min(0.5, -vy * 0.35)));
  ctx.fillStyle = SPOTLIGHT;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  roundRect(ctx, -size / 2, -size / 2, size, size, 9);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  roundRectPath(ctx, -3.5, -10, 7, 12, 3.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -1, 7.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.moveTo(0, 6.5);
  ctx.lineTo(0, 10);
  ctx.stroke();
  ctx.restore();

  // How far through the course.
  ctx.fillStyle = LINE;
  ctx.fillRect(0, h - 3, w, 3);
  ctx.fillStyle = INK;
  ctx.fillRect(0, h - 3, (w * Math.min(flight.time, flight.end)) / flight.end, 3);
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, Math.max(0, h), Math.min(r, w / 2, Math.max(0, h) / 2));
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fill();
}
