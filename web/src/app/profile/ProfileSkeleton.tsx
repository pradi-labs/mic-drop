import { Bone, BoneCard, Skeleton } from "@/components/ui/Skeleton";

/** Profile while it loads (#139): the streak, reminder, name, 5 words and settings. */
export function ProfileSkeleton() {
  return (
    <Skeleton className="flex flex-col">
      <BoneCard className="mb-5 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <Bone className="h-[22px] w-32" />
            <Bone className="h-[13px] w-16" />
          </div>
          <Bone className="my-[2px] h-[13px] w-44" />
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <Bone className="h-[11px] w-2.5" />
              <Bone className="my-0.5 size-7 rounded-full" />
              <Bone className="h-[11px] w-3" />
            </div>
          ))}
        </div>
      </BoneCard>
      <div className="pb-5">
        <div className="flex min-h-11 items-center justify-between gap-4">
          <Bone className="h-[15px] w-44" />
          <Bone className="h-8 w-[52px] rounded-full" />
        </div>
      </div>
      <div className="border-t border-line pt-5 pb-6">
        <Bone className="mb-3 h-[11px] w-20" />
        <Bone className="h-12 w-full rounded-xl" />
      </div>
      <div className="border-t border-line pt-5 pb-6">
        <Bone className="mb-3 h-[11px] w-24" />
        {[2, 3].map((n) => (
          <div key={n} className="flex gap-2 pb-2 last:pb-0">
            {Array.from({ length: n }, (_, i) => (
              <Bone key={i} className="h-11 flex-1 rounded-xl" />
            ))}
          </div>
        ))}
      </div>
      <div className="border-t border-line pt-5">
        <Bone className="mb-3 h-[11px] w-16" />
        {["w-44", "w-20", "w-24"].map((w, i) => (
          <div key={i} className="flex min-h-14 items-center justify-between gap-4 border-t border-line">
            <Bone className={`h-[15px] ${w}`} />
            <Bone className="h-[13px] w-24" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
        <Bone className="h-[13px] w-40" />
        <Bone className="h-11 w-[104px] rounded-full" />
      </div>
    </Skeleton>
  );
}
