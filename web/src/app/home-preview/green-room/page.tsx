import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import GreenRoom from "@/app/green-room/page";
import { TabBarView } from "@/components/TabBar";

// Development and Vercel previews only (lib/previews.ts): the Green Room placeholder with the tab bar, signed out.
export default function Preview() {
  if (previewsOff()) notFound();
  return (
    <>
      <GreenRoom />
      <TabBarView current="/green-room" />
    </>
  );
}
