import type { ReactNode } from "react";

// Grey shapes in a page's own layout while its data loads (#139), so the page doesn't start blank
// and nothing jumps when the content lands. Each page's skeleton is next to its view.

/** One shape. Give it a size, and a rounding if it isn't a line of text. */
export function Bone({ className = "" }: { className?: string }) {
  return <span className={`block shrink-0 bg-off ${/\brounded/.test(className) ? "" : "rounded-md"} ${className}`} />;
}

/** The same outline as the real cards, with shapes inside. */
export function BoneCard({ className = "", children }: { className?: string; children?: ReactNode }) {
  return <div className={`rounded-2xl border border-line bg-card p-4 ${className}`}>{children}</div>;
}

/**
 * Around a page's shapes. Screen readers hear "Loading" and none of the shapes. They fade in after
 * a moment (.skeleton in globals.css), so a page that loads at once doesn't flash grey.
 */
export function Skeleton({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <div role="status" className="contents">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className={`skeleton ${className}`}>
        {children}
      </div>
    </div>
  );
}
