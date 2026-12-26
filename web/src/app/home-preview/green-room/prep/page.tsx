import { notFound } from "next/navigation";
import { PrepScreen } from "@/app/green-room/prep/PrepScreen";
import { previewsOff } from "@/lib/previews";

// Development and Vercel previews only (lib/previews.ts): rehearsal prep (#136), saved under a sample id,
// with a sample script.
export default function Preview() {
  if (previewsOff()) notFound();
  return <PrepScreen userId="preview" home="/home-preview/green-room" scripts={[{ id: "sample", title: "The laptop story" }]} />;
}
