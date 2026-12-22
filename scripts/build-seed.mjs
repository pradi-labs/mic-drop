// Builds supabase/seed.sql from supabase/seed/*.json.
// Run after editing prompts, exercises, emotions or emotion sentences:  node scripts/build-seed.mjs
// Safe to run in Supabase more than once: rows are upserted by id.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(readFileSync(join(root, "supabase/seed", f), "utf8"));

const q = (v) => (v === null || v === undefined ? "null" : `'${String(v).replaceAll("'", "''")}'`);
const j = (v) => `${q(JSON.stringify(v))}::jsonb`;

const prompts = read("prompts.json");
const exercises = read("exercises.json");
const emotions = read("emotions.json");
const sentences = read("emotion_sentences.json");

// Plain text only: no em dashes in anything the app shows (house style).
const noDash = (id, ...texts) => {
  for (const t of texts) if (t && /[\u2013\u2014]/.test(t)) throw new Error(`${id}: use a comma or a full stop, not a dash`);
};

const metrics = ["rate", "pause", "melody", "volume", "tonality"];
const groups = [...metrics, "articulation"]; // the Green Room's own group (#123): exercises, no score
for (const e of exercises) {
  if (!groups.includes(e.metric)) throw new Error(`${e.id}: bad metric ${e.metric}`);
  for (const k of ["title", "source", "instruction", "steps", "duration_s", "goal", "check_type"]) {
    if (e[k] === undefined) throw new Error(`${e.id}: missing ${k}`);
  }
  if (e.in_app !== undefined && typeof e.in_app !== "boolean") throw new Error(`${e.id}: in_app must be true or false`);
  if (e.green_room !== undefined && typeof e.green_room !== "boolean") throw new Error(`${e.id}: green_room must be true or false`);
  // Every in_app exercise is in the Green Room (#81), so it isn't repeated in exercises.json.
  if (e.in_app && e.green_room === false) throw new Error(`${e.id}: an in_app exercise is always in the Green Room`);
}
// The app offers one exercise per metric (#58). Spotlight Flight, volume's, is seeded by its own
// migration (20261216060000), which is also where it's marked in_app.
for (const m of groups) {
  if (exercises.filter((e) => e.metric === m && e.in_app).length > 1) throw new Error(`more than one in_app ${m} exercise`);
}

// Emotion range. Every profile describes the same features, in the units analysis/app/metrics/emotion.py measures.
const FEATURES = [
  "pitch_mean_st", "pitch_sd_st", "pitch_range_st", "end_contour_st", "energy_db",
  "dynamic_range_db", "rate_pct", "pause_pct", "hnr_db", "spectral_tilt_db",
];
const CATEGORIES = ["high_energy", "low_energy", "social"];
for (const e of emotions) {
  if (e.id === "neutral") throw new Error("neutral is the baseline take, not an emotion");
  if (!CATEGORIES.includes(e.category)) throw new Error(`${e.id}: bad category ${e.category}`);
  for (const k of ["arousal", "valence"]) {
    if (typeof e[k] !== "number" || e[k] < -1 || e[k] > 1) throw new Error(`${e.id}: ${k} must be -1 to 1`);
  }
  if (!e.label || !e.cue) throw new Error(`${e.id}: missing label or cue`);
  noDash(e.id, e.label, e.cue);
  const keys = Object.keys(e.reference_profile ?? {});
  for (const f of FEATURES) {
    const r = e.reference_profile?.[f];
    if (!r || !["up", "down", "same"].includes(r.dir) || !(r.size > 0)) throw new Error(`${e.id}: bad ${f}`);
  }
  if (keys.length !== FEATURES.length) throw new Error(`${e.id}: unknown feature in ${keys.join(", ")}`);
}
for (const c of CATEGORIES) {
  if (emotions.filter((e) => e.category === c).length < 1) throw new Error(`no ${c} emotions`);
}

// Rough English syllable count, for the speaking rate. A sentence's "syllables" key overrides it
// where the guess is off (names like Pune).
function syllablesIn(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  return Math.max(1, (w.match(/[aeiouy]{1,2}/g) ?? []).length);
}
const ids = new Set();
for (const s of sentences) {
  if (ids.has(s.id)) throw new Error(`${s.id}: used twice`);
  ids.add(s.id);
  const words = s.text.split(/\s+/).length;
  // Three sentences a take, and a slow sad read should stay near 20 seconds.
  if (words < 8 || words > 11) throw new Error(`${s.id}: ${words} words, keep it to 8 to 11`);
  noDash(s.id, s.text);
  s.syllables ??= s.text.split(/\s+/).reduce((n, w) => n + syllablesIn(w), 0);
}

const promptRows = prompts.map((p) => `  (${q(p.id)}, ${q(p.text)}, ${q(p.category)}, ${q(p.source)})`);
const exerciseRows = exercises.map(
  (e) =>
    `  (${[
      q(e.id), q(e.metric), q(e.title), q(e.source), q(e.instruction), j(e.steps),
      e.duration_s, q(e.script), q(e.goal), q(e.check_type), j(e.check_params ?? {}),
      q(e.basis ?? "measured"), e.in_app === true, e.in_app === true || e.green_room === true,
    ].join(", ")})`,
);

const emotionRows = emotions.map(
  (e) =>
    `  (${[
      q(e.id), q(e.label), q(e.category), e.arousal, e.valence, q(e.cue), q(e.ml_label), j(e.reference_profile),
    ].join(", ")})`,
);
const sentenceRows = sentences.map((s) => `  (${q(s.id)}, ${q(s.text)}, ${s.syllables})`);

const sql = `-- Generated by scripts/build-seed.mjs from supabase/seed/*.json. Do not edit by hand.

insert into public.prompts (id, text, category, source) values
${promptRows.join(",\n")}
on conflict (id) do update set text = excluded.text, category = excluded.category, source = excluded.source;

insert into public.exercises (id, metric, title, source, instruction, steps, duration_s, script, goal, check_type, check_params, basis, in_app, green_room) values
${exerciseRows.join(",\n")}
on conflict (id) do update set
  metric = excluded.metric, title = excluded.title, source = excluded.source,
  instruction = excluded.instruction, steps = excluded.steps, duration_s = excluded.duration_s,
  script = excluded.script, goal = excluded.goal, check_type = excluded.check_type,
  check_params = excluded.check_params, basis = excluded.basis, in_app = excluded.in_app, green_room = excluded.green_room;

insert into public.emotions (id, label, category, arousal, valence, cue, ml_label, reference_profile) values
${emotionRows.join(",\n")}
on conflict (id) do update set
  label = excluded.label, category = excluded.category, arousal = excluded.arousal,
  valence = excluded.valence, cue = excluded.cue, ml_label = excluded.ml_label,
  reference_profile = excluded.reference_profile;

insert into public.emotion_sentences (id, text, syllables) values
${sentenceRows.join(",\n")}
on conflict (id) do update set text = excluded.text, syllables = excluded.syllables;
`;

writeFileSync(join(root, "supabase/seed.sql"), sql);
const perMetric = metrics.map((m) => `${m} ${exercises.filter((e) => e.metric === m).length}`).join(", ");
console.log(
  `seed.sql: ${prompts.length} prompts, ${exercises.length} exercises (${perMetric}), ` +
    `${emotions.length} emotions, ${sentences.length} emotion sentences`,
);
