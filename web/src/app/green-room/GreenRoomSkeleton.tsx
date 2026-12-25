import { Bone, Skeleton } from "@/components/ui/Skeleton";
import { Hero, MirrorFrame } from "./Hero";

/** The Green Room while it loads (#139). The curtain and the lit mirror are always the same, so they're real. */
export function GreenRoomSkeleton() {
  return (
    <>
      <Hero>
        <MirrorFrame>
          <Skeleton className="flex flex-1 flex-col justify-between gap-3">
            <Bone className="h-[11px] w-32" />
            <div className="flex flex-col gap-2">
              <Bone className="h-5 w-full" />
              <Bone className="h-5 w-3/5" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Bone className="h-3 w-32" />
              <Bone className="h-[34px] w-[82px] rounded-full" />
            </div>
          </Skeleton>
        </MirrorFrame>
      </Hero>
      <div aria-hidden="true" className="skeleton flex flex-col px-5 pb-7">
        <Bone className="mt-6 mb-3 h-5 w-52" />
        <div className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)] items-center gap-3 rounded-[18px] border border-line bg-card p-2.5">
          <Bone className="h-[100px] rounded-[12px]" />
          <div className="flex flex-col gap-2 pr-1">
            <Bone className="h-2.5 w-24" />
            <Bone className="h-[18px] w-20" />
            <Bone className="h-3 w-full" />
            <Bone className="h-3 w-full" />
            <Bone className="h-3 w-2/3" />
            <div className="flex items-center justify-between gap-2">
              <Bone className="h-[11px] w-20" />
              <Bone className="size-[30px] rounded-full" />
            </div>
          </div>
        </div>
        <Bone className="mt-6 mb-3 h-5 w-24" />
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-2.5 rounded-[18px] border border-line bg-card px-2.5 pt-2.5 pb-3">
              <Bone className="h-[95px] rounded-[12px]" />
              <div className="flex flex-col gap-2 px-1">
                <Bone className="h-2.5 w-16" />
                <Bone className="h-[17px] w-24" />
                <Bone className="h-3 w-full" />
                <Bone className="h-3 w-2/3" />
              </div>
              <div className="flex items-center justify-between gap-2 px-1">
                <Bone className="h-[11px] w-16" />
                <Bone className="size-[30px] rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
