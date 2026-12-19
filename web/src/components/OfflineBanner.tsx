"use client";

import { useSyncExternalStore } from "react";
import { Banner } from "@/components/ui/Banner";

// Edge-Offline: a banner on top while the phone has no connection. Takes stay on the device,
// and Stage offers to send an unscored one (PendingTake) once it's back.
function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function OfflineBanner() {
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  if (!offline) return null;
  return (
    <div className="sticky top-0 z-40 px-5 pt-[max(12px,env(safe-area-inset-top))]">
      <Banner tone="offline">
        <p className="text-sm leading-[1.4]">You&rsquo;re offline. Takes are saved on this phone; send them from Stage when you&rsquo;re back.</p>
      </Banner>
    </div>
  );
}
