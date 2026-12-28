import { useEffect } from "react";

/** A new step in the same page starts at the top: on a small phone the last one may have been scrolled. */
export function useFromTop(step: string | number) {
  useEffect(() => {
    // Braces: newer Chrome returns a promise from scrollTo, which React would take as the clean-up.
    window.scrollTo(0, 0);
  }, [step]);
}
