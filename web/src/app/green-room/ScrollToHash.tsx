"use client";

import { useEffect } from "react";

// The list streams in after the page, so the browser's own jump to #pause finds nothing yet.
// Once it's here, go to the section the link asked for (the Dashboard's "Practise in the Green Room").
export function ScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    document.getElementById(id)?.scrollIntoView({ block: "start" });
    // Only once: coming Back from an exercise keeps the place you'd scrolled to.
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  return null;
}
