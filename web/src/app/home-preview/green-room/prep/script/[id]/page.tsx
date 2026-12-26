import { notFound } from "next/navigation";
import { Suspense } from "react";
import { previewsOff } from "@/lib/previews";
import { SampleScript } from "./SampleScript";

// Development and Vercel previews only (lib/previews.ts): a marked script, with sample marks and
// nothing saved. /home-preview/green-room/prep/script/sample, or /new for an empty one.
// &fail=1: marking doesn't work.
export default function Preview(props: PageProps<"/home-preview/green-room/prep/script/[id]">) {
  if (previewsOff()) notFound();
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithState params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function WithState({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, { fail }] = await Promise.all([params, searchParams]);
  return <SampleScript key={id} id={id} fail={!!fail} />;
}
