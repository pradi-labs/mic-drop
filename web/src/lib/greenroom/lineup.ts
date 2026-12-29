import { type Group, measureOf } from "@/lib/exercise/model";
import { addDays } from "@/lib/home/model";
import { METRICS, type Metric } from "@/lib/scorecard/model";
import { type Attempt, exerciseScore } from "@/lib/stage/model";

/** `in_app`: the app's own exercise for its metric (#58). `green_room`: it opens here (#81). */
export type RoomRow = { id: string; metric: Group; title: string; instruction: string; duration_s: number; check_type: string; in_app: boolean; green_room: boolean };

/** One of the person's saved takes, of any exercise. */
export type Play = Attempt & { exercise_id: string };

export type RoomGame = {
  id: string;
  metric: Group;
  title: string;
  blurb: string;
  duration_s: number;
  href: string;
  /** "Best 12.6 semitones", or "Not played yet". */
  best: string;
};

export type Room = { focus: RoomGame | null; games: RoomGame[] };

export const TWISTER_ID = "A1-tongue-twister";

/** Emotion range has its own screen (#70); the rest, Spotlight Flight's game included, open here. */
const hrefFor = (row: RoomRow) => (row.check_type === "emotion_range" ? "/range" : `/exercise/${row.id}?from=green-room`);

/** The card's one line. The exercise's own instruction is written for its first screen, so it's longer. */
const BLURB: Record<string, string> = {
  "M1-siren": "Slide up one sentence, down the next.",
  "R5-rush-and-land": "Rush the details, land the big moments.",
  "V5-spotlight-flight": "Your voice flies the light.",
  "A1-tongue-twister": "Fast, crisp, no tangles.",
  "P1-swap-the-um": "Swap every um for a silent beat.",
  "T5-emotion-range": "Same lines, three different moods.",
  "V2-land-the-last-word": "Full energy to the very last word.",
  "T2-land-it-down": "End every line like closing a door.",
};

// The order of the design's grid. This week's focus is above the grid as well as in it.
const ORDER: Group[] = ["melody", "rate", "volume", "articulation", "pause", "tonality"];

/**
 * The Green Room's games (#136): every exercise with the `green_room` flag, the app's own for each
 * metric first, then the extras. The rest of the library isn't shown until it opens.
 */
export function greenRoom(rows: RoomRow[], focus: Metric | null, plays: Play[], today: string): Room {
  const place = (r: RoomRow) => ORDER.indexOf(r.metric);
  // Articulation has no exercise of the app's own, so its first one counts as that.
  const own = (r: RoomRow) => r.in_app || r.metric === "articulation";
  const open = rows
    .filter((r) => r.green_room)
    .sort((a, b) => Number(own(b)) - Number(own(a)) || place(a) - place(b) || a.id.localeCompare(b.id));
  const games = open.map((r): RoomGame => {
    const mine = plays.filter((p) => p.exercise_id === r.id);
    return {
      id: r.id,
      metric: r.metric,
      title: r.title,
      blurb: BLURB[r.id] ?? r.instruction,
      duration_s: r.duration_s,
      href: hrefFor(r),
      best: r.id === TWISTER_ID ? streakText(mine, today) : bestText(mine),
    };
  });
  const mine = focus && METRICS.includes(focus) ? open.find((r) => r.metric === focus && r.in_app) : undefined;
  return { focus: games.find((g) => g.id === mine?.id) ?? null, games };
}

const one = (v: number) => (Math.round(v * 10) / 10).toString();

/** The best take by the exercise's own number, as Stage's graph picks it. */
function bestText(plays: Play[]): string {
  const endings = bestEndings(plays);
  if (endings) return endings;
  const measured = plays.flatMap((p) => {
    const m = measureOf(p.result);
    return m ? [{ m, score: exerciseScore(p.result, p.passed) ?? 0, result: p.result as Record<string, unknown> }] : [];
  });
  if (!measured.length) return plays.length ? "Not scored yet" : "Not played yet";
  const best = measured.reduce((a, b) => {
    if (b.score !== a.score) return b.score > a.score ? b : a;
    if (b.m.better === "band") return a;
    return (b.m.better === "higher" ? b.m.value > a.m.value : b.m.value < a.m.value) ? b : a;
  });
  const { value, unit } = best.m;
  if (best.result.slower_pct != null && value <= 0) return "Not there yet"; // no slower at the big moments, or faster
  if (unit === "lines cleared") return `Best ${value} of ${best.result.gates} lines`;
  if (unit.startsWith("%")) return `Best ${one(value)}${unit}`;
  return `Best ${one(value)} ${unit}`;
}

/**
 * Land it down: "Best 8 of 8 endings". Its goal moves with how many endings were heard, so takes
 * compare by share. Not in measureOf: Stage's graph has one goal line for the whole week.
 */
function bestEndings(plays: Play[]): string | null {
  let best: { falling: number; measured: number } | null = null;
  for (const { result } of plays) {
    const falling = result?.falling;
    const measured = result?.measured;
    if (typeof falling !== "number" || typeof measured !== "number" || !measured) continue;
    const ahead = best ? falling / measured - best.falling / best.measured : 1;
    if (ahead > 0 || (ahead === 0 && falling > best!.falling)) best = { falling, measured };
  }
  return best && `Best ${best.falling} of ${best.measured} endings`;
}

/** Days in a row with a clean twister, up to today, or yesterday while today's isn't done yet. */
export function twisterStreak(plays: Pick<Play, "passed" | "local_date">[], today: string): number {
  const days = new Set(plays.filter((p) => p.passed).map((p) => p.local_date));
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  for (; days.has(day); day = addDays(day, -1)) n++;
  return n;
}

function streakText(plays: Play[], today: string): string {
  const n = twisterStreak(plays, today);
  if (n) return `Streak ${n} ${n === 1 ? "day" : "days"}`;
  return plays.length ? "Start a new streak" : "Not played yet";
}

/** Which week in a row this metric is the focus: 3 when the last three picks were the same one. */
export function focusWeek(weeks: { metric: string; start_date: string }[]): number {
  const starts = new Set<string>();
  for (const w of weeks) {
    if (w.metric !== weeks[0].metric) break;
    starts.add(w.start_date.slice(0, 10));
  }
  return starts.size;
}
