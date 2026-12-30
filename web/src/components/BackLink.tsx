import Link from "next/link";

/**
 * The arrow at the top left of a full-screen page. In its own file so a page that only needs Back doesn't load the recorder.
 * `prefetch={false}` on Record: before the first take, Stage loaded ahead of time is "onboarding first", kept for 5 minutes.
 */
export function BackLink({ href = "/", prefetch }: { href?: string; prefetch?: false }) {
  return (
    <div className="min-w-11">
      <Link href={href} prefetch={prefetch} aria-label="Back" className="flex size-11 items-center justify-center rounded-full">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </Link>
    </div>
  );
}
