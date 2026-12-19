import { notFound } from "next/navigation";
import GreenRoom from "@/app/green-room/page";
import { TabBarView } from "@/components/TabBar";

// Development only: the Green Room placeholder with the tab bar, signed out.
export default function Preview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <GreenRoom />
      <TabBarView current="/green-room" />
    </>
  );
}
