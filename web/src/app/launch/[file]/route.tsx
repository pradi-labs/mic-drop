import { ImageResponse } from "next/og";
import { MicIcon } from "@/components/MicIcon";
import {
  MARK_RADIUS,
  MARK_SIZE,
  INK,
  PAPER,
  SPOTLIGHT,
} from "@/components/AppMark";
import { LAUNCH_SCREENS } from "../screens";

// iPhone launch images for the home screen app. iPhone ignores the manifest's background colour
// and shows a blank (often black) screen while the app opens, unless it has a launch image for
// that exact screen size. Each one is the paper background with the app mark in the middle.
// Built once per deploy (generateStaticParams), served as /launch/1290x2796.png.

export function generateStaticParams() {
  return LAUNCH_SCREENS.map((s) => ({
    file: `${s.width * s.ratio}x${s.height * s.ratio}.png`,
  }));
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  const screen = LAUNCH_SCREENS.find(
    (s) => file === `${s.width * s.ratio}x${s.height * s.ratio}.png`,
  );
  if (!screen) return new Response("Not found", { status: 404 });
  const r = screen.ratio;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        background: PAPER,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: MARK_SIZE * r,
          height: MARK_SIZE * r,
          borderRadius: MARK_RADIUS * r,
          background: SPOTLIGHT,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <MicIcon size={MARK_SIZE * 0.55 * r} color={INK} />
      </div>
    </div>,
    { width: screen.width * r, height: screen.height * r },
  );
}
