import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GreenRoomSkeleton } from "@/app/green-room/GreenRoomSkeleton";
import { GreenRoomView } from "@/app/green-room/GreenRoomView";
import { TabBarView } from "@/components/TabBar";
import { greenRoom, type Play, type RoomRow } from "@/lib/greenroom/lineup";
import { previewsOff } from "@/lib/previews";
import { METRICS, type Metric } from "@/lib/scorecard/model";
import { TWISTERS } from "@/lib/stage/twisters";

// Development and Vercel previews only (lib/previews.ts): the Green Room (#82) with the seeded
// library and the tab bar. ?focus=rate|pause|melody|volume|tonality picks this week's focus
// (default melody); ?focus=none has none; ?state=empty is a list that didn't load; ?twister=4 is
// the longest twister.
const ROWS: Omit<RoomRow, "in_app" | "green_room">[] = [
  { id: "R1-pace-lock", metric: "rate", title: "Pace lock", instruction: "Read the passage at a steady 140 words a minute.", duration_s: 120, check_type: "wpm_band" },
  { id: "R5-rush-and-land", metric: "rate", title: "Rush and Land", instruction: "Rush the details, then slow right down for the moments that matter.", duration_s: 300, check_type: "rush_and_land" },
  { id: "R2-three-gears", metric: "rate", title: "Three gears", instruction: "Say the same lines slow, normal, then fast.", duration_s: 120, check_type: "three_gears" },
  { id: "R3-slow-key-line", metric: "rate", title: "Slow the key line", instruction: "Answer a prompt, and say your most important sentence slower.", duration_s: 120, check_type: "key_line_slower" },
  { id: "R4-breath-per-idea", metric: "rate", title: "Breath per idea", instruction: "Breathe only at each / mark.", duration_s: 120, check_type: "pause_at_marks" },
  { id: "P1-swap-the-um", metric: "pause", title: "Swap the um", instruction: "Every time an um is coming, close your mouth and stay silent.", duration_s: 90, check_type: "filler_rate" },
  { id: "P2-marked-script", metric: "pause", title: "Marked script", instruction: "Pause short at / and long at //.", duration_s: 120, check_type: "pause_at_marks" },
  { id: "P3-power-pause", metric: "pause", title: "Power pause", instruction: "Tell a short story and pause before the punchline.", duration_s: 60, check_type: "power_pause" },
  { id: "P4-comma-full-stop", metric: "pause", title: "Comma and full stop beats", instruction: "One beat at a comma, two beats at a full stop.", duration_s: 120, check_type: "pause_ratio" },
  { id: "M1-siren", metric: "melody", title: "Siren", instruction: "Slide your voice up through one sentence, then down through the next.", duration_s: 180, check_type: "pitch_range" },
  { id: "M2-move-the-stress", metric: "melody", title: "Move the stress", instruction: "Say one sentence 7 times, stressing a different word each time.", duration_s: 120, check_type: "stress_peaks" },
  { id: "M3-read-to-a-child", metric: "melody", title: "Read it to a child", instruction: "Read a short story as if to a 6-year-old.", duration_s: 120, check_type: "spread_vs_baseline" },
  { id: "M4-pitch-steps", metric: "melody", title: "Pitch steps", instruction: 'Say "ma" on 5 rising steps, then 5 falling.', duration_s: 60, check_type: "pitch_steps" },
  { id: "V1-volume-ladder", metric: "volume", title: "Volume ladder", instruction: "Count 1 to 10, louder on every number.", duration_s: 60, check_type: "loudness_ladder" },
  { id: "V2-land-the-last-word", metric: "volume", title: "Land the last word", instruction: "Keep full energy to the very last word of each sentence.", duration_s: 120, check_type: "end_drop" },
  { id: "V3-back-wall", metric: "volume", title: "Back wall", instruction: "Speak as if to someone at the back of a room.", duration_s: 60, check_type: "level_vs_baseline" },
  { id: "V4-whisper-to-stage", metric: "volume", title: "Whisper to stage", instruction: "Alternate hushed lines and full-voice lines.", duration_s: 120, check_type: "alternating_contrast" },
  { id: "T1-one-line-five-intents", metric: "tonality", title: "One line, five intents", instruction: "Say one line five ways: warm, firm, excited, worried, curious.", duration_s: 120, check_type: "llm_intents" },
  { id: "T2-land-it-down", metric: "tonality", title: "Land it down", instruction: "End every statement with a falling pitch.", duration_s: 60, check_type: "falling_endings" },
  { id: "T3-audible-smile", metric: "tonality", title: "Audible smile", instruction: "Read a welcome twice: neutral, then smiling.", duration_s: 60, check_type: "smile_compare" },
  { id: "T4-be-your-five-words", metric: "tonality", title: "Be your 5 words", instruction: "Introduce yourself so you sound like your 5 words.", duration_s: 60, check_type: "llm_five_words" },
  { id: "T5-emotion-range", metric: "tonality", title: "Emotion range", instruction: "Read the same three sentences flat, then in three different emotions.", duration_s: 90, check_type: "emotion_range" },
  { id: "V5-spotlight-flight", metric: "volume", title: "Spotlight Flight", instruction: "Fly the spotlight with your voice: soft lines low, loud lines high.", duration_s: 90, check_type: "game" },
  { id: "A1-tongue-twister", metric: "articulation", title: "Tongue twister", instruction: "Say today's twister three times, clearly and at a good pace.", duration_s: 60, check_type: "tongue_twister" },
];

const IN_APP = ["R5-rush-and-land", "P1-swap-the-um", "M1-siren", "V5-spotlight-flight", "T5-emotion-range"];
// #81: the app's five and the extras the analysis can check.
const GREEN_ROOM = [...IN_APP, "V2-land-the-last-word", "T2-land-it-down", "A1-tongue-twister"];

type Query = Promise<Record<string, string | string[] | undefined>>;

// Sample takes, as the analysis saves them. ?played=none for someone who hasn't played yet.
const DAY = "2026-12-24";
const PLAYS: Play[] = [
  { exercise_id: "M1-siren", local_date: "2026-12-22", passed: true, result: { range_st: 12.6, min_semitones: 8 } },
  { exercise_id: "M1-siren", local_date: "2026-12-21", passed: false, result: { range_st: 7.1, min_semitones: 8 } },
  { exercise_id: "R5-rush-and-land", local_date: "2026-12-23", passed: true, result: { slower_pct: 31, min_slower_pct: 20 } },
  { exercise_id: "V5-spotlight-flight", local_date: "2026-12-20", passed: true, result: { cleared: 17, gates: 20 } },
  { exercise_id: "P1-swap-the-um", local_date: "2026-12-19", passed: true, result: { fillers_per_min: 1.2, max_per_min: 2 } },
  ...[19, 20, 21, 22, 23].map((d) => ({ exercise_id: "A1-tongue-twister", local_date: `2026-12-${d}`, passed: true, result: { clear_pct: 95 } })),
];

export default function Preview(props: { searchParams: Query }) {
  if (previewsOff()) notFound();
  return (
    <>
      <main className="flex flex-1 flex-col">
        <Suspense fallback={<GreenRoomSkeleton />}>
          <WithFocus searchParams={props.searchParams} />
        </Suspense>
      </main>
      <TabBarView current="/green-room" />
    </>
  );
}

async function WithFocus({ searchParams }: { searchParams: Query }) {
  const { focus: f, state, played, twister } = await searchParams;
  if (state === "loading") return <GreenRoomSkeleton />;
  const focus = f === "none" ? null : METRICS.includes(f as Metric) ? (f as Metric) : "melody";
  const rows = state === "empty" ? [] : ROWS.map((r) => ({ ...r, in_app: IN_APP.includes(r.id), green_room: GREEN_ROOM.includes(r.id) }));
  const plays = played === "none" ? [] : PLAYS;
  return (
    <GreenRoomView
      data={{ userId: "preview", room: greenRoom(rows, focus, plays, DAY), day: DAY, twister: TWISTERS[Number(twister ?? 16) % TWISTERS.length], played: plays.length, week: 3 }}
    />
  );
}
