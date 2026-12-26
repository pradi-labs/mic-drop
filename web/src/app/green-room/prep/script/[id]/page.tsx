import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ScriptScreen } from "./ScriptScreen";

// One script and how to say it (docs/prd-marked-script.md). An id with nothing saved is a new
// script. The screen reads it itself, so coming back to this page never shows an old copy.
export default function ScriptPage(props: PageProps<"/green-room/prep/script/[id]">) {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <WithId params={props.params} />
    </Suspense>
  );
}

async function WithId({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) notFound();
  return <ScriptScreen key={id} id={id} />;
}
