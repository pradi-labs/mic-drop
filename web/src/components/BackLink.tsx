import Link from "next/link";

/**
 * The arrow at the top left of a full-screen page. In its own file so a page that only needs Back doesn't load the recorder.
 * `prefetch={false}` on Record: before the first take, Stage loaded ahead of time is "onboarding first", kept for 5 minutes.
 * `reload`, for the first take: a full page load, so the browser doesn't keep that same answer from tapping Back.
 */
export function BackLink({ href = "/", prefetch, reload = false }: { href?: string; prefetch?: false; reload?: boolean }) {
  const className = "flex size-11 items-center justify-center rounded-full";
  const arrow = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
  return (
    <div className="min-w-11">
      {reload ? (
        <a href={href} aria-label="Back" className={className}>
          {arrow}
        </a>
      ) : (
        <Link href={href} prefetch={prefetch} aria-label="Back" className={className}>
          {arrow}
        </Link>
      )}
    </div>
  );
}
