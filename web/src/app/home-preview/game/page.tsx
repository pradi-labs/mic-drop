import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import { SpotlightFlight } from "@/app/exercise/[id]/SpotlightFlight";
import { type Demo, DEMOS } from "@/lib/game/flight";

// Development and Vercel previews only (lib/previews.ts): Spotlight Flight without saving (plan 1.5a). The preview pane has no mic, so
// by default holding the screen (or Space) is your loud voice; ?mic=1 listens to the real mic;
// ?demo=good | flat | shy | shouter | trails | nopunch plays itself, right or with that mistake.
export default function Preview(props: PageProps<"/home-preview/game">) {
  if (previewsOff()) notFound();
  return (
    <Suspense fallback={null}>
      <WithMode searchParams={props.searchParams} />
    </Suspense>
  );
}

async function WithMode({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const mic = params.mic === "1";
  const demo = typeof params.demo === "string" && params.demo in DEMOS ? (params.demo as Demo) : undefined;
  return <SpotlightFlight key={demo ?? "play"} simulate={!mic} demo={demo} />;
}
