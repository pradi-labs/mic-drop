import { Bone, BoneCard, Skeleton } from "@/components/ui/Skeleton";

/** The Dashboard while it loads (#139): the summary line, the two big cards and the first of the rest. */
export function DashboardSkeleton() {
  return (
    <Skeleton>
      <Bone className="-mt-2 mb-5 h-[13px] w-52" />
      <div className="flex flex-col gap-3">
        <MetricBones />
        <MetricBones action />
        <Bone className="mt-2 h-5 w-20" />
        <MetricBones small />
      </div>
    </Skeleton>
  );
}

function MetricBones({ action = false, small = false }: { action?: boolean; small?: boolean }) {
  return (
    <BoneCard>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          {!small && <Bone className="h-[11px] w-20" />}
          <Bone className="h-[22px] w-28" />
          <Bone className="h-[15px] w-36" />
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Bone className="h-7 w-11" />
          <Bone className="h-[11px] w-24" />
        </div>
      </div>
      <Bone className={`mt-3 w-full rounded-xl ${small ? "h-[140px]" : "h-[153px]"}`} />
      {!small && (
        <div className="flex flex-col gap-1.5 pt-4">
          <Bone className="h-4 w-3/5" />
          <Bone className="h-4 w-1/4" />
        </div>
      )}
      {action && <Bone className="mt-4 h-[52px] w-full rounded-full" />}
    </BoneCard>
  );
}
