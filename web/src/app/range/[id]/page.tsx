import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";

// Emotion range report (#70). For now just the Range score; the full report is the next PR.
export default function RangeReportPage(props: PageProps<"/range/[id]">) {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <Report params={props.params} />
    </Suspense>
  );
}

async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("emotion_sessions").select("status, range_score").eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <div className="flex-1" />
      <section className="flex flex-col gap-3" role="status">
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">Emotion range</p>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">
          {data.status === "done" ? `Range ${data.range_score} out of 10` : "Not scored yet."}
        </h1>
      </section>
      <div className="flex-1" />
      <Link href="/" className="flex h-[52px] items-center justify-center rounded-full border border-line-strong bg-card text-[15px] font-medium">
        Back to Home
      </Link>
    </main>
  );
}
