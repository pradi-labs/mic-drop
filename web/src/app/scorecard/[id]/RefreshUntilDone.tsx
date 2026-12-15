"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// While a take is still scoring, re-read the page every few seconds; the server swaps in the
// scorecard (or the failed screen) once the recording's status changes.
export function RefreshUntilDone({ everyMs = 3000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(id);
  }, [router, everyMs]);
  return null;
}
