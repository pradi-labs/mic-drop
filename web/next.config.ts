import type { NextConfig } from "next";
import { TAB_CACHE_SECONDS } from "./src/lib/tabCache";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // #88: a tab you opened in the last 5 minutes shows again at once, from the browser's memory.
    // After a save, the next tab you open refreshes, which empties it (lib/tabCache.ts).
    staleTimes: { dynamic: TAB_CACHE_SECONDS },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
