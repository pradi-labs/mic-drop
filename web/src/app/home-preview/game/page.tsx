import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SpotlightFlight } from "@/app/exercise/[id]/SpotlightFlight";

// Development only: Spotlight Flight without saving (plan 1.5a). The preview pane has no mic, so
// by default holding the screen (or Space) is your loud voice; ?mic=1 listens to the real mic.
export default function Preview(props: PageProps<"/home-preview/game">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={null}>
      <WithMode searchParams={props.searchParams} />
    </Suspense>
  );
}

async function WithMode({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const mic = (await searchParams).mic === "1";
  return <SpotlightFlight simulate={!mic} />;
}
