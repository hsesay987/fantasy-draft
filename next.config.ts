import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // Six Degrees was called Daisy Chain on its first day; links shared then still open.
  redirects: async () => [
    { source: "/daisychain/:topic*", destination: "/sixdegrees/:topic*", permanent: true },
    { source: "/games/daisy-chain", destination: "/games/six-degrees", permanent: true },
  ],
  // No other site may show TopPic in a frame, and browsers must not guess file types.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.nba.com",
      },
      {
        protocol: "https",
        hostname: "www.basketball-reference.com",
      },
      {
        protocol: "https",
        hostname: "i.cdn.turner.com",
      },
      {
        protocol: "https",
        hostname: "a.espncdn.com",
      },      // Game reels draw these pictures onto a canvas, so they must come through the same-origin image route.
      { protocol: "https", hostname: "thumb.wikimedia.org" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
      { protocol: "https", hostname: "cdn.jsdelivr.net" },
      { protocol: "https", hostname: "flagcdn.com" },
      { protocol: "https", hostname: "s4.anilist.co" },
      { protocol: "https", hostname: "raw.githubusercontent.com" },
      { protocol: "https", hostname: "static.wikia.nocookie.net" },
      { protocol: "https", hostname: "images.openfoodfacts.org" },
      { protocol: "https", hostname: "images.openbeautyfacts.org" },
      { protocol: "https", hostname: "images.openproductsfacts.org" },
      { protocol: "https", hostname: "images.openpetfoodfacts.org" },
    ],
  },
};

// Sentry build plugin: source maps are uploaded only when SENTRY_AUTH_TOKEN (+ org/project) are set; otherwise it is inert.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
});
