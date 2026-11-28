
import type { NextConfig } from "next";

const API_PROXY_TARGET = (
  process.env.API_PROXY_TARGET ||
  "https://smart-school-system-1-kevh.onrender.com/api"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  allowedDevOrigins: ["169.254.120.109"],

  eslint: {
    ignoreDuringBuilds: true,
  },

  typescript: {
    ignoreBuildErrors: true,
  },

  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${API_PROXY_TARGET}/:path*`,
      },
    ];
  },
};

export default nextConfig;
