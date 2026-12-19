import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Sans, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import { OfflineBanner } from "@/components/OfflineBanner";
import { TabBar } from "@/components/TabBar";
import { startupImages } from "./launch/screens";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"] });
const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: "italic",
});

export const metadata: Metadata = {
  title: "Mic Drop",
  description: "A fitness tracker for your voice.",
  appleWebApp: {
    capable: true,
    title: "Mic Drop",
    statusBarStyle: "default",
    startupImage: startupImages, // the iPhone launch screen (app/launch)
  },
  // Next writes `capable: true` as the newer mobile-web-app-capable tag only. iPhone still needs
  // the apple- one before it shows the launch images above, so the home screen app opened on
  // black without it.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: "#FAF8F5",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${instrumentSans.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      {/* On a laptop the phone layout sits in a 480 px column (ui-spec: Sizes). */}
      <body className="min-h-full bg-paper font-sans text-ink">
        <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
          <OfflineBanner />
          {children}
          <Suspense fallback={null}>
            <TabBar />
          </Suspense>
        </div>
      </body>
    </html>
  );
}
