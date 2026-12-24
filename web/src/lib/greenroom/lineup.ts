import type { Group } from "@/lib/exercise/model";
import { METRICS, type Metric } from "@/lib/scorecard/model";

/** `in_app`: the app's own exercise for its metric (#58). `green_room`: it opens here (#81). */
export type RoomRow = { id: string; metric: Group; title: string; instruction: string; duration_s: number; check_type: string; in_app: boolean; green_room: boolean };

export type RoomExercise = RoomRow & { href: string; onStage: boolean };
export type RoomSection = { metric: Group; focus: boolean; open: RoomExercise[]; soon: RoomRow[] };

/** Replaced, not coming soon: Pace lock, by Rush and Land (#134). Its row stays for past takes. */
const RETIRED = new Set(["R1-pace-lock"]);

/** Emotion range has its own screen (#70); the rest, Spotlight Flight's game included, open here. */
const hrefFor = (row: RoomRow) => (row.check_type === "emotion_range" ? "/range" : `/exercise/${row.id}`);

/**
 * One section per metric, this week's focus first, then the usual order, then Articulation (#123). An exercise opens when it
 * has the `green_room` flag, which the analysis goes by too; the rest of the library is "Coming
 * soon". The app's own comes first, and for the focus metric it's the one on Stage.
 */
export function greenRoom(rows: RoomRow[], focus: Metric | null): RoomSection[] {
  const order: Group[] = [...(focus ? [focus] : []), ...METRICS.filter((m) => m !== focus), "articulation"];
  return order.map((metric) => {
    const mine = rows
      .filter((r) => r.metric === metric)
      .sort((a, b) => Number(b.in_app) - Number(a.in_app) || a.id.localeCompare(b.id));
    return {
      metric,
      focus: metric === focus,
      open: mine.filter((r) => r.green_room).map((r) => ({ ...r, href: hrefFor(r), onStage: metric === focus && r.in_app })),
      soon: mine.filter((r) => !r.green_room && !RETIRED.has(r.id)),
    };
  });
}
