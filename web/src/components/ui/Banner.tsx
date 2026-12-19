import type { ReactNode } from "react";

// Banners (design v2, Edge-Banners.html). Each has an icon and words, never colour alone.
// info: beta notes. warn: noisy, too quiet, too loud. error: upload failed. offline.

export type BannerTone = "info" | "warn" | "error" | "offline";

const TONE: Record<BannerTone, { box: string; icon: string; action: string }> = {
  info: { box: "bg-card border-line", icon: "text-ink", action: "text-ink" },
  warn: { box: "bg-warn-tint border-[#F2DFA6]", icon: "text-warn", action: "text-warn" },
  error: { box: "bg-error-tint border-[#F3C7CF]", icon: "text-error", action: "text-error" },
  offline: { box: "bg-muted border-line-strong", icon: "text-ink", action: "text-ink" },
};

export function Banner({ tone = "warn", children, action }: { tone?: BannerTone; children: ReactNode; action?: ReactNode }) {
  const t = TONE[tone];
  return (
    <div role="status" className={`flex items-start gap-2.5 rounded-[14px] border px-3.5 py-3 ${t.box}`}>
      <span className={`shrink-0 pt-px ${t.icon}`}>
        <BannerIcon tone={tone} />
      </span>
      <div className="flex-1 text-sm leading-[1.4] text-ink">{children}</div>
      {/* The action keeps a 44 px tap target without making the banner taller. */}
      {action && (
        <span className={`-my-3 -mr-1.5 flex shrink-0 text-[13px] font-medium leading-none whitespace-nowrap underline underline-offset-[3px] [&>*]:flex [&>*]:min-h-11 [&>*]:min-w-11 [&>*]:items-center [&>*]:justify-center [&>*]:px-1.5 ${t.action}`}>
          {action}
        </span>
      )}
    </div>
  );
}

function BannerIcon({ tone }: { tone: BannerTone }) {
  const path =
    tone === "offline"
      ? "M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.1-1.6M2 9.5a15 15 0 0 1 4.3-2.8M22 9.5A15 15 0 0 0 10.7 5.1M12 20h.01"
      : tone === "info"
        ? "M12 11v5.5M12 7.5h.01"
        : "M12 7.5v5.5M12 16.5h.01";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {tone !== "offline" && <circle cx="12" cy="12" r="9.5" />}
      <path d={path} />
    </svg>
  );
}
