import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { Suspense } from "react";
import { ProfileView } from "@/app/profile/ProfileView";
import { TabBarView } from "@/components/TabBar";

// Development and Vercel previews only (lib/previews.ts): Profile with example values (#61). Changes pretend to save.
// /home-preview/profile?state=filled (default) | empty
export default function Preview(props: PageProps<"/home-preview/profile">) {
  if (previewsOff()) notFound();
  return (
    <>
      <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
        <h1 className="pb-5 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Profile</h1>
        <Suspense fallback={null}>
          <WithState searchParams={props.searchParams} />
        </Suspense>
      </main>
      <TabBarView current="/profile" />
    </>
  );
}

async function WithState({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const empty = (await searchParams).state === "empty";
  return (
    <ProfileView
      preview
      userId="preview"
      email="prashasti@example.com"
      initial={
        empty
          ? { name: "", words: [], timezone: "Asia/Kolkata" }
          : { name: "Prashasti", words: ["warm", "clear", "calm"], timezone: "Asia/Kolkata" }
      }
    />
  );
}
