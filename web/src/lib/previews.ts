/**
 * The sample screens (/home-preview, /scorecard/preview): on in development and on Vercel's
 * preview deployments, so a branch's animations can be watched on a phone; off on the live app.
 * VERCEL_ENV is "production", "preview" or "development" on Vercel, and unset elsewhere, where a
 * production build (next build, next start) keeps them off as before.
 */
export function previewsOff(): boolean {
  const vercel = process.env.VERCEL_ENV;
  return vercel
    ? vercel === "production"
    : process.env.NODE_ENV === "production";
}
