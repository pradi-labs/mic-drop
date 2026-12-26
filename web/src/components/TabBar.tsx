"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLayoutEffect, useState, useTransition } from "react";
import { takeChanged } from "@/lib/tabCache";
import { TabSkeleton } from "./TabSkeleton";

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
 * long one scrolls behind it. `mt-auto` keeps it at the bottom when nothing above it takes up
 * space, such as app/loading.tsx, which floats over the page (#157). Design: the nav in design/screens/Stage-Today.html.
 */
export function TabBar() {
  const path = usePathname();
  const isTab = TABS.some((t) => t.href === path);
  const refreshing = useFreshOnReturn(isTab ? path : null);
  if (!isTab) return null;
  return (
    <>
      {refreshing && <TabSkeleton path={path} />}
      <TabBarView current={path} />
    </>
  );
}

/**
 * A tab opened again within TAB_CACHE_SECONDS comes from the browser's cache, so it shows at once
 * (#88). If anything was saved since (lib/tabCache.ts), the cached copy is out of date: fetch it
 * again, and keep the screen hidden until the fresh one is in, so an old score or an exercise
 * not yet done never shows. The refresh empties the cache, so the other tabs load fresh too.
 * Returns whether it's hidden now, so the bar can show the tab's skeleton (#139).
 */
function useFreshOnReturn(path: string | null): boolean {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [late, setLate] = useState(false);
  // Before paint, so the cached copy isn't shown for a frame.
  useLayoutEffect(() => {
    if (path && takeChanged()) startRefresh(() => router.refresh());
  }, [path, router]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!refreshing) return void delete root.dataset.refreshing;
    root.dataset.refreshing = "";
    // Never stuck hidden: offline, or a refresh that doesn't come back.
    const id = setTimeout(() => {
      delete root.dataset.refreshing;
      setLate(true);
    }, 5000);
    return () => {
      clearTimeout(id);
      setLate(false);
    };
  }, [refreshing]);
  return refreshing && !late;
}

/** The bar itself, with `current` marked. The dev preview of Stage shows it too. */
export function TabBarView({ current: path }: { current: string }) {
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-10 mt-auto flex min-h-[84px] border-t border-line bg-card px-2 pb-[max(20px,env(safe-area-inset-bottom))]"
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
