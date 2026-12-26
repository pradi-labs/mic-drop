import { DashboardSkeleton } from "@/app/dashboard/DashboardSkeleton";
import { GreenRoomSkeleton } from "@/app/green-room/GreenRoomSkeleton";
import { ProfileSkeleton } from "@/app/profile/ProfileSkeleton";
import { StageSkeleton } from "@/app/StageSkeleton";

const TITLE = "font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]";

/**
 * Over a tab whose old copy is hidden while the fresh one loads (TabBar, #88, #139). Under the bar
 * and the offline banner, and under Stage's curtains.
 */
export function TabSkeleton({ path }: { path: string }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-[5] mx-auto flex max-w-[480px] flex-col overflow-hidden bg-paper">
      {path === "/" && <StageSkeleton />}
      {path === "/dashboard" && (
        <div className="px-5 pt-[52px]">
          <p className={`${TITLE} pb-4`}>Dashboard</p>
          <DashboardSkeleton />
        </div>
      )}
      {path === "/green-room" && <GreenRoomSkeleton />}
      {path === "/profile" && (
        <div className="px-5 pt-[52px]">
          <p className={`${TITLE} pb-5`}>Profile</p>
          <ProfileSkeleton />
        </div>
      )}
    </div>
  );
}
