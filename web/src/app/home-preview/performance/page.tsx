import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import { PerformanceScreen, type PerfPreview } from "@/app/performance/PerformanceScreen";

// Development and Vercel previews only (lib/previews.ts): the Performance with sample data (Aditya, week 3).
// /home-preview/performance?phase=play (default: the whole sequence) | closed | opening (&at=0..1, default 0.5) | ready | live | bow | short
export default function Preview(props: PageProps<"/home-preview/performance">) {
  if (previewsOff()) notFound();
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithPhase searchParams={props.searchParams} />
    </Suspense>
  );
}

const PROMPTS = [
  { id: "a", text: "Tell us about a time you were wrong, and what changed." },
  { id: "b", text: "What’s a small thing that made your week better?" },
  { id: "c", text: "Pitch your favourite place to eat to someone who’s never been." },
];

async function WithPhase({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const q = String(params.phase ?? "play");
  const at = Math.min(1, Math.max(0, Number(params.at ?? 0.5) || 0));
  const preview: PerfPreview | undefined =
    q === "opening"
      ? { phase: "opening", at }
      : q === "closed" || q === "ready" || q === "live" || q === "bow"
      ? { phase: q }
      : q === "short"
        ? { phase: "bow", durationS: 22 }
        : undefined;
  return <PerformanceScreen name="Aditya" week={3} prompts={PROMPTS} preview={preview} />;
}
