import path from "node:path";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import type { RemotePattern } from "next/dist/shared/lib/image-config";
import createNextIntlPlugin from "next-intl/plugin";
import { MARKDOWN_REWRITES } from "./src/lib/markdown/rewrites";

const withNextIntl = createNextIntlPlugin();

/**
 * Allow product/asset images served by the configured Repalis backend or CDN.
 */
function repalisImagePatterns(): RemotePattern[] {
  const hosts = new Set<string>(["localhost", "127.0.0.1"]);
  for (const raw of [
    process.env.REPALIS_IMAGES_URL,
    process.env.REPALIS_API_URL,
  ]) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      hosts.add(new URL(trimmed).hostname);
    } catch {
      // Malformed URL — skip.
    }
  }
  const s3Host = process.env.S3_PUBLIC_IMAGES_BUCKET_HOSTNAME?.trim();
  if (s3Host) hosts.add(s3Host);

  return [...hosts].flatMap((hostname) => [
    { protocol: "http" as const, hostname, pathname: "/**" },
    { protocol: "https" as const, hostname, pathname: "/**" },
  ]);
}

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: [
    "shop.lvh.me",
    "*.trycloudflare.com",
    "192.168.33.13",
    "**.repalis.localhost",
  ],
  env: {
    NEXT_PUBLIC_SENTRY_DSN: process.env.SENTRY_DSN || "",
  },
  reactCompiler: true,
  experimental: {
    // Real 404 responses for missing products, categories and policies render
    // app/global-not-found.tsx (see src/proxy.ts).
    globalNotFound: true,
    // Order documents go through a Server Action: up to 4 MB, plus the form
    // around the file. Vercel refuses a request body over 4.5 MB.
    serverActions: { bodySizeLimit: "4.5mb" },
    // Lets `instant()` from @next/playwright pause navigations in a production
    // build. Only for test builds: never set it on a public deployment.
    exposeTestingApiInProductionBuild: process.env.EXPOSE_TESTING_API === "1",
  },
  turbopack: {
    root: path.resolve(__dirname, "../.."),
  },
  async rewrites() {
    return { beforeFiles: MARKDOWN_REWRITES, afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        // Other sites can't show the store in a frame and trick a shopper into
        // clicking it. Not a Content-Security-Policy here: file downloads set
        // their own (`sandbox`), and the two would compete for one header.
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      },
    ];
  },
  cacheComponents: true,
  // Links prefetch one App Shell per route instead of every visible URL. A
  // link that should load its own content before the click asks for it with
  // `prefetch={true}`, or on hover, focus or touch with <IntentLink>.
  partialPrefetching: true,
  cacheLife: {
    tenMinutes: {
      stale: 300, // 5 minutes client stale window
      revalidate: 600, // 10 minutes until background revalidation
      expire: 3600, // 1 hour max before recompute on idle entries
    },
    // Products and collections. Webhooks expire them as soon as they change
    // (src/lib/webhooks), so an idle entry can safely be served stale while
    // a fresh copy renders in the background, instead of making the next
    // visit wait for the Store API. Low-traffic pages are idle for hours, so
    // with a one-hour expire most of their visits waited. Data without a
    // webhook (categories, policies, sellers, sitemaps) stays on tenMinutes.
    catalog: {
      stale: 300, // 5 minutes client stale window
      revalidate: 600, // 10 minutes until background revalidation
      expire: 86400, // 1 day
    },
  },
  images: {
    qualities: [25, 50, 75, 85, 100],
    dangerouslyAllowLocalIP: true, // Allow localhost images in development
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    remotePatterns: [
      // Derived from REPALIS_IMAGES_URL (if set) or REPALIS_API_URL.
      ...repalisImagePatterns(),
      // Hosted demo / tunnel backends whose image host differs from REPALIS_API_URL.
    ],
  },
};

const configWithIntl = withNextIntl(nextConfig);

export default process.env.SENTRY_DSN
  ? withSentryConfig(configWithIntl, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: !process.env.CI,

      // Upload a larger set of source maps for prettier stack traces (increases build time)
      widenClientFileUpload: true,

      // Automatically delete source maps after uploading to Sentry
      // so they are not served publicly
      sourcemaps: {
        deleteSourcemapsAfterUpload: true,
      },

      // Disables the Sentry SDK build-time telemetry
      telemetry: false,
    })
  : configWithIntl;
