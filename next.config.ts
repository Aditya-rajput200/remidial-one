import type { NextConfig } from "next";
import { seoRedirects } from "./lib/seo/redirects";

const nextConfig: NextConfig = {
  images: {
    // Profile photos and whiteboard uploads are served from Vercel Blob.
    // Google profile photos (writer studio "Continue with Google") come from lh3.
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
    ],
  },
  experimental: {
    // Reuse a visited/prefetched dynamic page's server payload for 30s
    // (Next ≥15 defaults to 0 = refetch on every navigation). Dashboard pages
    // fetch their own data client-side through a SWR cache (lib/client), so
    // this only skips re-requesting the near-empty page shell — revisits and
    // tab switches feel instant. Logout does a full reload, which drops it.
    staleTimes: {
      dynamic: 30,
      static: 300,
    },
  },
  // /seo-pages lists every route by reading app/**/page.tsx at request time
  // (lib/seo/routeScan.ts) — ship those files with that one route.
  outputFileTracingIncludes: {
    "/seo-pages": ["./app/**/page.tsx", "./app/**/page.ts"],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Deliberately limited CSP: blocks framing, <base> hijacking and plugins
          // without restricting scripts or connections (analytics, LiveKit, Blob).
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Canonical host is www.remedial-one.in (matches SITE_URL in lib/seo.ts
      // and the sitemap it generates) — force the apex domain over to it so
      // Googlebot never crawls/reads the sitemap from a host that doesn't
      // match the URLs inside it (that mismatch is what Search Console's
      // "URL not allowed for a Sitemap at this location" error means).
      {
        source: "/:path*",
        has: [{ type: "host", value: "remedial-one.in" }],
        destination: "https://www.remedial-one.in/:path*",
        permanent: true,
      },
      // Page 1 of the blog listing is /blog itself.
      { source: "/blog/page/1", destination: "/blog", permanent: true },
      // Every content-consolidation redirect lives in lib/seo/redirects.ts so
      // the sitemap and the SEO audit can exclude/flag the same paths.
      ...seoRedirects.map(({ source, destination }) => ({ source, destination, permanent: true })),
    ];
  },
};

export default nextConfig;
