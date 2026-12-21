import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GreenRoomView } from "@/app/green-room/GreenRoomView";
import { TabBarView } from "@/components/TabBar";
import { greenRoom, type RoomRow } from "@/lib/greenroom/lineup";
import { previewsOff } from "@/lib/previews";
import { METRICS, type Metric } from "@/lib/scorecard/model";

// Development and Vercel previews only (lib/previews.ts): the Green Room (#82) with the seeded
// library and the tab bar. ?focus=rate|pause|melody|volume|tonality puts that metric first
// (default pause); ?focus=none has none; &flag=off is the database before #81's `green_room`;
// ?state=empty is a list that didn't load.
const ROWS: RoomRow[] = [
  { id: "R1-pace-lock", metric: "rate", title: "Pace lock", instruction: "Read the passage at a steady 140 words a minute.", duration_s: 120, check_type: "wpm_band" },
  { id: "R2-three-gears", metric: "rate", title: "Three gears", instruction: "Say the same lines slow, normal, then fast.", duration_s: 120, check_type: "three_gears" },
  { id: "R3-slow-key-line", metric: "rate", title: "Slow the key line", instruction: "Answer a prompt, and say your most important sentence slower.", duration_s: 120, check_type: "key_line_slower" },
  { id: "R4-breath-per-idea", metric: "rate", title: "Breath per idea", instruction: "Breathe only at each / mark.", duration_s: 120, check_type: "pause_at_marks" },
  { id: "P1-swap-the-um", metric: "pause", title: "Swap the um", instruction: "Every time an um is coming, close your mouth and stay silent.", duration_s: 90, check_type: "filler_rate" },
  { id: "P2-marked-script", metric: "pause", title: "Marked script", instruction: "Pause short at / and long at //.", duration_s: 120, check_type: "pause_at_marks" },
  { id: "P3-power-pause", metric: "pause", title: "Power pause", instruction: "Tell a short story and pause before the punchline.", duration_s: 60, check_type: "power_pause" },
  { id: "P4-comma-full-stop", metric: "pause", title: "Comma and full stop beats", instruction: "One beat at a comma, two beats at a full stop.", duration_s: 120, check_type: "pause_ratio" },
  { id: "M1-siren", metric: "melody", title: "Siren", instruction: "Glide from your lowest note to your highest and back.", duration_s: 60, check_type: "pitch_range" },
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
];

const OFFERED: Record<Metric, { id: string }> = {
  rate: { id: "R1-pace-lock" },
  pause: { id: "P1-swap-the-um" },
  melody: { id: "M1-siren" },
  volume: { id: "V5-spotlight-flight" },
  tonality: { id: "T5-emotion-range" },
};
// #81: the app's five and the two extras the analysis can check.
const FLAGGED = new Set([...Object.values(OFFERED).map((o) => o.id), "V2-land-the-last-word", "T2-land-it-down"]);

type Query = Promise<Record<string, string | string[] | undefined>>;

export default function Preview(props: { searchParams: Query }) {
  if (previewsOff()) notFound();
  return (
    <>
      <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
        <h1 className="pb-2 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Green Room</h1>
        <Suspense fallback={null}>
          <WithFocus searchParams={props.searchParams} />
        </Suspense>
      </main>
      <TabBarView current="/green-room" />
    </>
  );
}

async function WithFocus({ searchParams }: { searchParams: Query }) {
  const { focus: f, flag, state } = await searchParams;
  const focus = f === "none" ? null : METRICS.includes(f as Metric) ? (f as Metric) : "pause";
  const rows = state === "empty" ? [] : flag === "off" ? ROWS : ROWS.map((r) => ({ ...r, green_room: FLAGGED.has(r.id) }));
  return <GreenRoomView sections={greenRoom(rows, focus, OFFERED)} />;
}
