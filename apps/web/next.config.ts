import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep temml server-side compatible and allow Supabase signed URL images
  images: {
    unoptimized: true,
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
