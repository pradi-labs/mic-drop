import { notFound } from "next/navigation";
import { HowItWorks } from "@/app/how-it-works/HowItWorks";
import { previewsOff } from "@/lib/previews";

// Development and Vercel previews only (lib/previews.ts): "How it works", without signing in.
export default function Preview() {
  if (previewsOff()) notFound();
  return <HowItWorks home="/home-preview/profile" />;
}
