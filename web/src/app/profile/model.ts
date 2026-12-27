// Profile (#61, plan 2.1): what you can change about yourself, cleaned before it's saved.
// Pure functions, so they're easy to check on their own.

export const NAME_MAX = 40;
export const WORDS_MAX = 5;
export const WORD_MAX = 20;
// The onboarding suggestions (ui-spec, "Your 5 words").
export const SUGGESTIONS = ["confident", "warm", "clear", "calm", "funny", "sharp", "kind", "bold"];

// What the reminder starts at when it's turned on.
export const DEFAULT_REMINDER = "20:00";

/** The database's "20:00:00" as the time field wants it, "20:00". */
export function reminderTime(saved: string | null | undefined): string | null {
  return saved ? saved.slice(0, 5) : null;
}

/** The greeting's name: spaces tidied and capped. Empty means "use the email" (null). */
export function cleanName(raw: string): string | null {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
  return name || null;
}

/** One of your 5 words: lower case, letters (any script) with inner hyphens or apostrophes, capped. */
export function cleanWord(raw: string): string | null {
  const word = raw
    .toLowerCase()
    .replace(/[^\p{L}\p{M}'-]+/gu, "") // \p{M}: vowel signs, as in Hindi
    .replace(/^['-]+|['-]+$/g, "")
    .slice(0, WORD_MAX);
  return word || null;
}

/** The list with `raw` added: cleaned, no repeats, at most WORDS_MAX. Unchanged if it can't go in. */
export function addWord(words: string[], raw: string): string[] {
  const word = cleanWord(raw);
  if (!word || words.includes(word) || words.length >= WORDS_MAX) return words;
  return [...words, word];
}

/** In rows of two or three, never one alone (#154), the shorter row first. Of five, the two longest
 * get the row of two, where there's most room. Otherwise the order stays. */
export function wordRows(words: string[]): string[][] {
  if (words.length < 2) return words.length ? [words] : [];
  let list = words;
  if (words.length === 5) {
    const long = [...words].sort((a, b) => b.length - a.length).slice(0, 2);
    list = [...words.filter((w) => long.includes(w)), ...words.filter((w) => !long.includes(w))];
  }
  const rows = Math.ceil(list.length / 3);
  const pairs = rows * 3 - list.length; // this many rows have two
  const out: string[][] = [];
  for (let i = 0; i < list.length; ) {
    const size = out.length < pairs ? 2 : 3;
    out.push(list.slice(i, i + size));
    i += size;
  }
  return out;
}

/** Several words at once ("Brave, Witty" pasted): split on commas and spaces, each added in turn. */
export function addWords(words: string[], raw: string): string[] {
  return raw.split(/[,\s]+/).reduce(addWord, words);
}

/** Words as saved before #61 could be anything: clean them the same way for display. */
export function cleanWords(words: string[] | null | undefined): string[] {
  return (words ?? []).reduce<string[]>((out, w) => addWord(out, w), []);
}

// Browsers still report some zones by their old names (Chrome says "Asia/Calcutta" for India),
// and the analysis and the default use the current ones. Old name → current name.
const CURRENT: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Dacca": "Asia/Dhaka",
  "Asia/Thimbu": "Asia/Thimphu",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "Pacific/Truk": "Pacific/Chuuk",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Enderbury": "Pacific/Kanton",
  "Africa/Asmera": "Africa/Asmara",
  "America/Godthab": "America/Nuuk",
};

/** A zone under its current name. */
export function currentZone(tz: string): string {
  return CURRENT[tz] ?? tz;
}

/** Every zone this browser knows, under current names, with `current` kept even if it's unknown. */
export function timeZones(current: string): string[] {
  let zones: string[] = [];
  try {
    zones = Intl.supportedValuesOf("timeZone");
  } catch {
    zones = [];
  }
  zones = [...new Set(zones.map(currentZone))].sort();
  if (!zones.includes(current)) zones = [current, ...zones];
  return zones;
}

/** The device's own zone under its current name, or null if the browser won't say. */
export function deviceZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz ? currentZone(tz) : null;
  } catch {
    return null;
  }
}

/** Zones grouped by region for the picker: [["Asia", [...]], ...], in the list's order. */
export function zoneGroups(zones: string[]): [string, string[]][] {
  const groups = new Map<string, string[]>();
  for (const z of zones) {
    const region = z.includes("/") ? z.split("/")[0] : "Other";
    groups.set(region, [...(groups.get(region) ?? []), z]);
  }
  return [...groups];
}

/** "Asia/Kolkata" → "Kolkata (GMT+5:30)"; "America/Indiana/Knox" → "Knox, Indiana (GMT-6)". */
export function zoneLabel(tz: string, at: Date = new Date()): string {
  const city = tz
    .split("/")
    .slice(1)
    .reverse()
    .join(", ")
    .replace(/_/g, " ") || tz;
  try {
    const offset = new Intl.DateTimeFormat("en-GB", { timeZone: tz, timeZoneName: "shortOffset" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value;
    return offset ? `${city} (${offset})` : city;
  } catch {
    return city;
  }
}

/** "214 MB", "8.4 MB", "640 KB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(0, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}
