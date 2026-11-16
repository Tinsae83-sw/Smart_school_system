import type { NextConfig } from "next";

// Development must never reach the live school data by accident, so only
// production builds fall back to the hosted API.
const DEFAULT_API_TARGET =
  process.env.NODE_ENV === "development"
    ? "http://localhost:5000/api"
    : "https://smart-school-system-1-kevh.onrender.com/api";

const API_PROXY_TARGET = (process.env.API_PROXY_TARGET || DEFAULT_API_TARGET).replace(/\/+$/, "");

const privatePageHeaders = [
  { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
  { key: "Pragma", value: "no-cache" },
  { key: "Expires", value: "0" }
];

const protectedPrefixes = [
  "/admin",
  "/student",
  "/teacher",
  "/parent",
  "/principal",
  "/vp-academic",
  "/vp-administration",
  "/department-head",
  "/ptsa-representative",
  "/sic-member",
  "/finance",
  "/registeral",
  "/sessions",
  "/change-password"
];

const nextConfig: NextConfig = {
  allowedDevOrigins: ["169.254.120.109"],
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async headers() {
    return [
      ...protectedPrefixes.flatMap((prefix) => [
        { source: prefix, headers: privatePageHeaders },
        { source: `${prefix}/:path*`, headers: privatePageHeaders }
      ]),
      {
        source: "/reset-password/:path*",
        headers: [
          ...privatePageHeaders,
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" }
        ]
      },
      {
        source: "/reset-password",
        headers: [
          ...privatePageHeaders,
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" }
        ]
      },
      { source: "/login", headers: privatePageHeaders },
      { source: "/forgot-password", headers: privatePageHeaders }
    ];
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
