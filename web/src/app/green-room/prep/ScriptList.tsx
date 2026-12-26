"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { listScripts, type ScriptRow } from "@/lib/greenroom/scriptStore";

/** "Your scripts" in Plan my prep: open one, or add one. `sample`: the preview's, nothing is read. */
export function ScriptList({ home, sample }: { home: string; sample?: ScriptRow[] }) {
  const router = useRouter();
  const [scripts, setScripts] = useState<ScriptRow[] | null | undefined>(sample);
  useEffect(() => {
    if (sample) return;
    let on = true;
    void listScripts().then((s) => on && setScripts(s));
    return () => void (on = false);
  }, [sample]);
  const base = `${home}/prep/script`;
  return (
    <section className="flex flex-col pt-7" aria-labelledby="your-scripts">
      <div className="flex items-center justify-between gap-3">
        <h2 id="your-scripts" className="font-display text-lg font-medium leading-[1.1]">
          Your scripts
        </h2>
        {/* Each new script gets its own address, so opening a new one never shows an old one. */}
        <button type="button" onClick={() => router.push(`${base}/${crypto.randomUUID()}`)} className="-mr-2 min-h-11 px-2 text-[13px] font-medium underline underline-offset-[3px]">
          Add a script
        </button>
      </div>
      {scripts === null && <p className="text-[13px] leading-[1.4] text-ink-2">Couldn’t load your scripts. Open this page again to retry.</p>}
      {scripts?.length === 0 && <p className="text-[13px] leading-[1.4] text-ink-2">Add your words, and see where to pause, slow down or lift your voice.</p>}
      {!!scripts?.length && (
        <ul className="mt-1 border-b border-line">
          {scripts.map((s) => (
            <li key={s.id} className="border-t border-line">
              <Link href={`${base}/${s.id}`} className="flex min-h-14 items-center justify-between gap-3 py-3">
                <span className="min-w-0 truncate text-[15px] font-medium leading-[1.2]">{s.title}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="shrink-0 stroke-ink-2" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
