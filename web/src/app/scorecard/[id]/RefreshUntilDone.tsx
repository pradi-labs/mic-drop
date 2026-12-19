"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Failed, Waiting } from "@/app/record/submit";
import { SLOW } from "@/lib/analysis/failure";

// A take that's still scoring ("processing"), opened from a link: re-read the page every few
// seconds so the server swaps in the scorecard (or the failed screen) once the status changes.
// If the service died mid-run the row never moves, so stop after GIVE_UP_MS and say so, with a
// way back to Home, where Retry starts it again.
const EVERY_MS = 3000;
const GIVE_UP_MS = 2 * 60 * 1000;

export function RefreshUntilDone({ again }: { again?: React.ReactNode }) {
  const router = useRouter();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (gaveUp) return;
    const started = Date.now();
    const id = setInterval(() => {
      if (Date.now() - started >= GIVE_UP_MS) setGaveUp(true);
      else router.refresh();
    }, EVERY_MS);
    return () => clearInterval(id);
  }, [router, gaveUp]);

  if (gaveUp) {
    return (
      <Failed
        failure={{ ...SLOW, retry: false, rerecord: false, body: "This one has been scoring for over two minutes, so something got stuck. If it’s saved on this phone, send it again, or check back later." }}
        actions={
          <>
            {again}
            <HomeLink label="Back to Stage" />
          </>
        }
      />
    );
  }
  return <Waiting phase="analysing" />;
}

function HomeLink({ label }: { label: string }) {
  return (
    <Link href="/" className="flex h-[52px] items-center justify-center rounded-full border border-ink bg-ink text-[15px] font-medium text-on-ink">
      {label}
    </Link>
  );
}
