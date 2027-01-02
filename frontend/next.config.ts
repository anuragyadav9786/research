import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Always put each page's title and address in <head>. By default Next.js
  // can send them later, in <body>, where Google ignores the address.
  htmlLimitedBots: /.*/,
  // Old addresses. What follows the "?" is kept.
  async redirects() {
    return [
      { source: "/research/top-performers", destination: "/research/highest-returns", permanent: true },
      { source: "/portfolio/mix", destination: "/portfolio/build", permanent: true },
    ];
  },
};

export default nextConfig;
