import { monday } from "./model";

/** Week 1 is the Monday-to-Sunday week someone joined; "Week 3 performance" counts from there. */
export function weekNumber(joinedDay: string, today: string): number {
  const days = (Date.parse(`${monday(today)}T00:00:00Z`) - Date.parse(`${monday(joinedDay)}T00:00:00Z`)) / 86_400_000;
  return Math.max(1, Math.floor(days / 7) + 1);
}

/** Prompts not used in the last 4 weeks first (shuffled), then the rest, so the list never runs dry. */
export function freshFirst<T extends { id: string }>(prompts: T[], recentIds: Set<string>, random = Math.random): T[] {
  const shuffle = (xs: T[]) => {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return [...shuffle(prompts.filter((p) => !recentIds.has(p.id))), ...shuffle(prompts.filter((p) => recentIds.has(p.id)))];
}
