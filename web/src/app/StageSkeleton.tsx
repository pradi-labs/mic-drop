import { Bone, BoneCard, Skeleton } from "@/components/ui/Skeleton";

const CARD = "rounded-[18px]";

/** Stage while it loads (#139): the twister, the focus card with its mic, and the graph. */
export function StageSkeleton() {
  return (
    <Skeleton className="flex flex-1 flex-col gap-3.5 pt-16 pr-[54px] pb-6 pl-5">
      <div className="flex flex-col items-center gap-2 px-3">
        <Bone className="mt-1 h-[18px] w-full" />
        <Bone className="h-[18px] w-3/5" />
        <Bone className="mt-0.5 h-[11px] w-36" />
      </div>
      <div className="h-1" />
      <BoneCard className={CARD}>
        <Bone className="h-[11px] w-40" />
        <Bone className="mt-1.5 h-6 w-28" />
        <Bone className="mt-2.5 h-[13px] w-36" />
        <Bone className="mt-2.5 h-[13px] w-full" />
        <Bone className="mt-[5px] h-[13px] w-2/3" />
        <Bone className="my-3.5 mt-[17px] h-1 w-full" />
        <div className="flex items-center justify-between gap-3 border-t border-line pt-3.5">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Bone className="h-3 w-24" />
            <Bone className="h-[18px] w-32 max-w-full" />
            <Bone className="h-[13px] w-full" />
            <Bone className="h-[13px] w-full" />
            <Bone className="h-[13px] w-2/5" />
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Bone className="size-[72px] rounded-full" />
            <Bone className="h-[11px] w-8" />
          </div>
        </div>
      </BoneCard>
      <BoneCard className={CARD}>
        <Bone className="h-[15px] w-24" />
        <Bone className="mt-2 h-3 w-44" />
        <Bone className="mt-3 h-[184px] w-full rounded-xl" />
      </BoneCard>
    </Skeleton>
  );
}
