import { Bone, BoneCard, Skeleton } from "@/components/ui/Skeleton";

/** Profile while it loads (#139): the streak, reminder, name, 5 words and settings. */
export function ProfileSkeleton() {
  return (
    <Skeleton className="flex flex-col">
      <BoneCard className="mb-5 grid grid-cols-2 gap-3">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Bone className="h-3 w-24" />
            <Bone className="h-[26px] w-16" />
          </div>
        ))}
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
        <div className="flex flex-wrap gap-2">
          {["w-20", "w-24", "w-20"].map((w, i) => (
            <Bone key={i} className={`h-9 rounded-full ${w}`} />
          ))}
        </div>
      </div>
      <div className="border-t border-line pt-5">
        <Bone className="mb-3 h-[11px] w-16" />
        {["w-44", "w-20", "w-16"].map((w, i) => (
          <div key={i} className="flex min-h-14 items-center justify-between gap-4 border-t border-line">
            <Bone className={`h-[15px] ${w}`} />
            <Bone className="h-[13px] w-24" />
          </div>
        ))}
      </div>
    </Skeleton>
  );
}
