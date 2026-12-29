"use client";

import { useEffect } from "react";
import { LogoScreen } from "@/components/LogoScreen";

/**
 * Onboarding opened by someone who has finished it. The browser keeps Stage for 5 minutes
 * (lib/tabCache.ts), so it can still hold the "onboarding first" answer from before the first take.
 * A full page load drops that copy; an ordinary link would come straight back here.
 */
export function ToStage() {
  useEffect(() => window.location.replace("/"), []);
  return <LogoScreen />;
}
