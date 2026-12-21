"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/Button";

// The list is kept in the browser for 5 minutes (lib/tabCache.ts), a failed one too: this asks again.
export function TryAgain() {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <Button onClick={() => start(() => router.refresh())} disabled={busy} aria-busy={busy}>
      {busy ? "Loading…" : "Try again"}
    </Button>
  );
}
