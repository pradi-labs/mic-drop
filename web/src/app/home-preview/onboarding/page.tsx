import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import { Onboarding, type Step } from "@/app/onboarding/Onboarding";

// Development and Vercel previews only (lib/previews.ts): the onboarding steps with sample data, no mic and no writes.
// /home-preview/onboarding?step=name | how | words | mic | good | quiet | blocked | home
export default function Preview(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (previewsOff()) notFound();
  return (
    <Suspense fallback={null}>
      <WithStep searchParams={props.searchParams} />
    </Suspense>
  );
}

const MIC = { mic: "ready", good: "good", quiet: "quiet", blocked: "blocked" } as const;

async function WithStep({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const step = String((await searchParams).step ?? "name");
  const micCheck = MIC[step as keyof typeof MIC];
  const start: Step = micCheck ? "mic" : step === "home" || step === "how" || step === "words" ? step : "name";
  return (
    <Onboarding
      key={step}
      userId="preview"
      name={start === "name" ? "" : "Aditya"}
      words={start === "words" ? ["confident", "warm", "clear"] : []}
      start={start}
      preview={{ micCheck: micCheck ?? "ready" }}
    />
  );
}
