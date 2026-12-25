import { notFound } from "next/navigation";
import { Suspense } from "react";
import { talkTake } from "@/lib/greenroom/prep";
import { previewsOff } from "@/lib/previews";
import { RecordScreen } from "@/app/record/RecordScreen";

// Development and Vercel previews only (lib/previews.ts): the Record screen with sample prompts,
// for trying "Or upload a video" (#93) without signing in. Analyse needs a signed-in user.
// ?talk=interview | presentation | toast | pitch | dress: opened from the rehearsal plan (#136).
export default function Preview(props: PageProps<"/home-preview/record">) {
  if (previewsOff()) notFound();
  return (
    <Suspense fallback={null}>
      <WithTalk searchParams={props.searchParams} />
    </Suspense>
  );
}

async function WithTalk({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const talk = talkTake((await searchParams).talk);
  return <RecordScreen key={talk?.text} prompts={PROMPTS} talk={talk} />;
}

const PROMPTS = [
  { id: "a", text: "Tell us about a time you were wrong, and what changed." },
  { id: "b", text: "What’s a small thing that made your week better?" },
];
