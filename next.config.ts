import type { NextConfig } from "next";

// Static export => can be uploaded to TapeOut DeWEB (files ≤ 8.4 MB, no server code).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
