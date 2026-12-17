"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// The three main screens (#59, plan 2.1). Record, the scorecard and the exercise screens open
// full screen over Stage, so the bar shows on these three paths only.
const TABS = [
  { href: "/", label: "Stage", icon: <StageIcon /> },
  { href: "/dashboard", label: "Dashboard", icon: <DashboardIcon /> },
  { href: "/profile", label: "Profile", icon: <ProfileIcon /> },
] as const;

/**
 * Sits at the end of the root layout's column and sticks to the bottom of the screen. A tab
 * screen's <main> takes `flex-1` (not `min-h-dvh`), so a short screen fills down to the bar and a
 * long one scrolls behind it. Design: the nav in design/screens/Progress.html.
 */
export function TabBar() {
  const path = usePathname();
  if (!TABS.some((t) => t.href === path)) return null;
  return <TabBarView current={path} />;
}

/** The bar itself, with `current` marked. The dev preview of Stage shows it too. */
export function TabBarView({ current: path }: { current: string }) {
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-10 flex border-t border-line bg-card px-3 pb-[max(12px,env(safe-area-inset-bottom))]"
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

// The mic on its stand (the design's Record tab icon): Stage is where you practise.
function StageIcon() {
  return (
    <Icon>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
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
      <path d="M4 21a8 8 0 0 1 16 0" />
    </Icon>
  );
}
