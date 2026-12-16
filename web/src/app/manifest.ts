import type { MetadataRoute } from "next";
import { PAPER, SPOTLIGHT } from "@/components/AppMark";

// Android builds the installed app's opening screen from this: background_color fills the screen
// and the icon sits in the middle. The icon is the yellow tile, so a yellow background makes the
// whole screen yellow with the mic in the middle, instead of a hard-edged yellow square on white.
// theme_color stays paper: Android keeps it for the bottom navigation bar the whole time the app
// is open (a page's own theme-color only reaches the status bar), so yellow there sat under every
// screen.

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mic Drop",
    short_name: "Mic Drop",
    description: "A fitness tracker for your voice.",
    start_url: "/",
    display: "standalone",
    background_color: SPOTLIGHT,
    theme_color: PAPER,
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      // The same full-bleed tile, marked safe to crop: Android shapes it to the phone's icon
      // shape (circle, squircle) instead of shrinking a square onto a white badge. The mic
      // fills 55% of the tile, inside the 80% safe zone.
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
