import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Always put each page's title and address in <head>. By default Next.js
  // can send them later, in <body>, where Google ignores the address.
  htmlLimitedBots: /.*/,
  // The page's old address.
  async redirects() {
    return [{ source: "/research/top-performers", destination: "/research/highest-returns", permanent: true }];
  },
};

export default nextConfig;
