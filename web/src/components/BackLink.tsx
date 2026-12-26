import Link from "next/link";

/** The arrow at the top left of a full-screen page. In its own file so a page that only needs Back doesn't load the recorder. */
export function BackLink({ href = "/" }: { href?: string }) {
  return (
    <div className="min-w-11">
      <Link href={href} aria-label="Back" className="flex size-11 items-center justify-center rounded-full">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </Link>
    </div>
  );
}
