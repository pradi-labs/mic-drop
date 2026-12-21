"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { TAB_CACHE_SECONDS } from "@/lib/tabCache";

// The four main screens (design v2). The exercise, the Performance and the scorecard open
// full screen over Stage, so the bar shows on these four paths only.
const TABS = [
  { href: "/", label: "Stage", icon: <StageIcon /> },
  { href: "/dashboard", label: "Dashboard", icon: <DashboardIcon /> },
  { href: "/green-room", label: "Green Room", icon: <GreenRoomIcon /> },
  { href: "/profile", label: "Profile", icon: <ProfileIcon /> },
] as const;

/**
 * Sits at the end of the root layout's column and sticks to the bottom of the screen. A tab
 * screen's <main> takes `flex-1` (not `min-h-dvh`), so a short screen fills down to the bar and a
 * long one scrolls behind it. Design: the nav in design/screens/Stage-Today.html.
 */
export function TabBar() {
  const path = usePathname();
  const isTab = TABS.some((t) => t.href === path);
  useFreshOnReturn(isTab ? path : null);
  if (!isTab) return null;
  return <TabBarView current={path} />;
}

// When each tab was last shown, in this page's memory.
const shownAt = new Map<string, number>();

/**
 * A tab opened again within TAB_CACHE_SECONDS comes from the browser's memory, so it shows at
 * once (#88). Its data may be out of date (a take or an exercise since), so fetch it again in
 * the background: the screen updates in place, without the blank wait. A first visit is
 * already fresh.
 */
function useFreshOnReturn(path: string | null) {
  const router = useRouter();
  useEffect(() => {
    if (!path) return;
    const last = shownAt.get(path);
    shownAt.set(path, Date.now());
    if (last != null && Date.now() - last < TAB_CACHE_SECONDS * 1000) router.refresh();
  }, [path, router]);
}

/** The bar itself, with `current` marked. The dev preview of Stage shows it too. */
export function TabBarView({ current: path }: { current: string }) {
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-10 flex min-h-[84px] border-t border-line bg-card px-2 pb-[max(20px,env(safe-area-inset-bottom))]"
    >
      {TABS.map((t) => {
        const current = t.href === path;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={current ? "page" : undefined}
            className={`flex min-h-11 flex-1 flex-col items-center gap-1 pt-2.5 text-[11px] leading-none ${
              current ? "font-semibold text-ink" : "text-ink-2"
            }`}
          >
            {t.icon}
            {t.label}
            <span className={`size-1 rounded-full ${current ? "bg-ink" : "bg-transparent"}`} />
          </Link>
        );
      })}
    </nav>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

// A stage with its curtain swag.
function StageIcon() {
  return (
    <Icon>
      <path d="M3 4h18M4 4v16M20 4v16M4 4c2 5 4 7 8 7s6-2 8-7M3 20h18" />
    </Icon>
  );
}

function DashboardIcon() {
  return (
    <Icon>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </Icon>
  );
}

function ProfileIcon() {
  return (
    <Icon>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </Icon>
  );
}

// A door: the Green Room, where you warm up before going on.
function GreenRoomIcon() {
  return (
    <Icon>
      <path d="M5 21V4a1 1 0 0 1 1-1h10l3 2v16M3 21h18M14 12h.01" />
    </Icon>
  );
}
