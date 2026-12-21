import { METRICS, type Metric } from "@/lib/scorecard/model";

/** `green_room` (#81) is missing until its migration is applied. */
export type RoomRow = { id: string; metric: Metric; title: string; instruction: string; duration_s: number; check_type: string; green_room?: boolean };

export type RoomExercise = RoomRow & { href: string; onStage: boolean };
export type RoomSection = { metric: Metric; focus: boolean; open: RoomExercise[]; soon: RoomRow[] };

/** The app's own exercise for each metric (lib/exercise/inApp.ts). */
type Offered = Partial<Record<Metric, { id: string }>>;

/** Emotion range has its own screen (#70); the rest, Spotlight Flight's game included, open here. */
const hrefFor = (row: RoomRow) => (row.check_type === "emotion_range" ? "/range" : `/exercise/${row.id}`);

/**
 * One section per metric, this week's focus first, then the usual order. An exercise opens when it
 * has the `green_room` flag, which the analysis goes by too; the rest of the library is "Coming
 * soon". Before the flag exists, only the app's own five open. The app's own comes first.
 */
export function greenRoom(rows: RoomRow[], focus: Metric | null, offered: Offered): RoomSection[] {
  const isOffered = (r: RoomRow) => offered[r.metric]?.id === r.id;
  const order = focus ? [focus, ...METRICS.filter((m) => m !== focus)] : [...METRICS];
  return order.map((metric) => {
    const mine = rows
      .filter((r) => r.metric === metric)
      .sort((a, b) => Number(isOffered(b)) - Number(isOffered(a)) || a.id.localeCompare(b.id));
    const opens = (r: RoomRow) => r.green_room ?? isOffered(r);
    return {
      metric,
      focus: metric === focus,
      open: mine.filter(opens).map((r) => ({ ...r, href: hrefFor(r), onStage: metric === focus && isOffered(r) })),
      soon: mine.filter((r) => !opens(r)),
    };
  });
}
