import { Bone, BoneCard, Skeleton } from "@/components/ui/Skeleton";

/** Profile while it loads (#139): the streak, your name, your 5 words and the reminder. */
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
      <div className="pb-6">
        <Bone className="mb-3 h-[11px] w-20" />
        <Bone className="h-12 w-full rounded-xl" />
        <Bone className="mt-2.5 h-[13px] w-56" />
      </div>
      <div className="border-t border-line pt-5 pb-6">
        <Bone className="mb-3 h-[11px] w-36" />
        <Bone className="h-[13px] w-full" />
        <Bone className="mt-1 mb-3.5 h-[13px] w-4/5" />
        <div className="flex flex-wrap gap-2 pb-3">
          {["w-20", "w-24", "w-20"].map((w, i) => (
            <Bone key={i} className={`h-9 rounded-full ${w}`} />
          ))}
        </div>
        <Bone className="h-12 w-full rounded-xl" />
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-line pt-5 pb-6">
        <div className="flex flex-1 flex-col gap-2">
          <Bone className="h-[11px] w-32" />
          <Bone className="h-[15px] w-48 max-w-full" />
          <Bone className="h-[13px] w-full" />
        </div>
        <Bone className="h-8 w-[52px] rounded-full" />
      </div>
    </Skeleton>
  );
}
