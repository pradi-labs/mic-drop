import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { RecordScreen } from "@/app/record/RecordScreen";

// Development and Vercel previews only (lib/previews.ts): the Record screen with sample prompts,
// for trying "Or upload a video" (#93) without signing in. Analyse needs a signed-in user.
export default function Preview() {
  if (previewsOff()) notFound();
  return <RecordScreen prompts={PROMPTS} />;
}

const PROMPTS = [
  { id: "a", text: "Tell us about a time you were wrong, and what changed." },
  { id: "b", text: "What’s a small thing that made your week better?" },
];
