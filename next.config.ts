import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The share-card font is read from disk at runtime by these routes.
  outputFileTracingIncludes: {
    "/opengraph-image": ["./src/app/api/og/fonts/**"],
    "/twitter-image": ["./src/app/api/og/fonts/**"],
    "/api/og": ["./src/app/api/og/fonts/**"],
  },
  partialPrefetching: true,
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
