import { Suspense } from "react";
import { ExerciseBack } from "@/app/exercise/[id]/ExerciseBack";
import { RecordBack } from "@/app/record/RecordBack";
import { BackLink } from "@/components/BackLink";
import { Bone, BoneCard, Skeleton } from "@/components/ui/Skeleton";

// The full-screen pages while they load (#139). Back is real, so a slow page can be left.

function Frame({ back = <BackLink />, side, children }: { back?: React.ReactNode; side?: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-10">
      <header className="-mx-2.5 flex min-h-11 items-center justify-between gap-2">
        {back}
        {side && <span aria-hidden="true" className={`skeleton mr-2.5 h-3.5 rounded-md bg-off ${side}`} />}
      </header>
      <Skeleton className="flex flex-1 flex-col">{children}</Skeleton>
    </main>
  );
}

/** A Back whose target is in the address, which the ready-made page doesn't have: so its own Suspense. */
function FromAddress({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<span className="size-11" />}>{children}</Suspense>;
}

/** An exercise's first screen, Emotion range's too: the title, its steps and the mic. */
export function ExerciseSkeleton() {
  return (
    <Frame back={<FromAddress><ExerciseBack /></FromAddress>} side="w-20">
      <Bone className="mt-4 h-[11px] w-32" />
      <Bone className="mt-2.5 h-9 w-52" />
      <div className="mt-5 border-b border-line">
        {["w-4/5", "w-full", "w-3/5"].map((w) => (
          <div key={w} className="flex gap-3.5 border-t border-line py-3">
            <Bone className="h-4 w-2.5" />
            <span className="flex-1">
              <Bone className={`h-4 ${w}`} />
            </span>
          </div>
        ))}
      </div>
      <Bone className="mt-6 h-4 w-3/5" />
      <div className="flex-1" />
      <Bone className="size-[88px] self-center rounded-full" />
    </Frame>
  );
}

/** Record: the prompt, the level line and the mic. */
export function RecordSkeleton() {
  return (
    <Frame back={<FromAddress><RecordBack /></FromAddress>} side="w-16">
      <Bone className="mt-5 h-[11px] w-24" />
      <Bone className="mt-4 h-6 w-full" />
      <Bone className="mt-2.5 h-6 w-3/5" />
      <div className="flex-1" />
      <Bone className="h-1 w-full" />
      <div className="flex-1" />
      <Bone className="mb-14 size-[88px] self-center rounded-full" />
    </Frame>
  );
}

/** A take's scorecard: the title, the overall score and the five rows. */
export function ScorecardSkeleton() {
  return (
    <Frame side="w-16">
      <div className="flex items-end justify-between gap-3 pt-3 pb-4">
        <Bone className="h-[30px] w-44" />
        <Bone className="h-[22px] w-14" />
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className={`flex h-[162px] flex-col justify-between pt-3.5 pb-5 ${i ? "border-t border-line" : ""}`}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-2">
              <Bone className="h-4 w-24" />
              <Bone className="h-[13px] w-40" />
            </div>
            <Bone className="h-[18px] w-16" />
          </div>
          <Bone className="h-[13px] w-44" />
          <div className="flex justify-end gap-6">
            <Bone className="size-5" />
            <Bone className="size-5" />
          </div>
        </div>
      ))}
    </Frame>
  );
}

/** Emotion range's report: the score, then a card for each emotion. */
export function RangeReportSkeleton() {
  return (
    <Frame>
      <Bone className="mt-3 h-[11px] w-28" />
      <Bone className="mt-3 h-14 w-28" />
      <Bone className="mt-3 mb-5 h-8 w-24 rounded-full" />
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <BoneCard key={i} className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <Bone className="h-5 w-24" />
              <Bone className="h-[18px] w-16" />
            </div>
            <Bone className="h-4 w-full" />
            <Bone className="h-4 w-3/5" />
            <Bone className="h-14 w-full rounded-xl" />
          </BoneCard>
        ))}
      </div>
    </Frame>
  );
}
