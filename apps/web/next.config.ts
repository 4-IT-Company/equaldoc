import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The export route reads these fonts from disk, so they must ship with it
  outputFileTracingIncludes: {
    "/api/documents/export": ["./src/fonts/*.woff2"],
  },
  // Keep temml server-side compatible and allow Supabase signed URL images
  images: {
    unoptimized: true,
  },
  turbopack: {
    root: process.cwd(),
  },
  // FLOW.md compatibility aliases. Resolved here, before rendering, so they keep
  // a real HTTP 307 now that workspace routes stream a loading.tsx fallback.
  // Query strings (e.g. ?item=) pass through. The alias pages remain as backup.
  async redirects() {
    return [
      {
        source: "/courses/:courseId/docs/:docId/read",
        destination: "/courses/:courseId/read/:docId",
        permanent: false,
      },
      {
        source: "/courses/:courseId/docs/:docId/review",
        destination: "/courses/:courseId/documents/:docId/review",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
