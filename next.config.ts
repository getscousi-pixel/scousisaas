import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: ["*.devtunnels.ms", "*.*.devtunnels.ms"],
};

export default nextConfig;
