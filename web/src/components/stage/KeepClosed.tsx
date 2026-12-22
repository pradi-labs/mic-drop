"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { ClosedStage } from "@/app/performance/ClosedStage";
import { curtainsClosed } from "@/lib/stage/curtainHandoff";

/**
 * For anything shown while a screen loads. Between Stage and the Performance it keeps the
 * curtains closed over the whole screen, so no logo or blank page cuts into the sequence (#119);
 * any other time it shows `children`.
 */
export function KeepClosed({ children }: { children: ReactNode }) {
  const closed = useSyncExternalStore(noop, curtainsClosed, () => false);
  if (!closed) return children;
  return (
    <div role="status" aria-label="Loading" className="fixed inset-0 z-50 mx-auto max-w-[480px]">
      <ClosedStage />
    </div>
  );
}

const noop = () => () => {};
