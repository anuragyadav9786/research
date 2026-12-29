import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Always put each page's title and address in <head>. By default Next.js
  // can send them later, in <body>, where Google ignores the address.
  htmlLimitedBots: /.*/,
};

export default nextConfig;
