import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Windows without Developer Mode cannot create the pnpm symlinks used by
  // standalone tracing. Docker/Linux production builds still emit standalone.
  output: process.platform === "win32" ? undefined : "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  allowedDevOrigins: ["127.0.0.1"],
  transpilePackages: ["@registrymesh/shared", "@registrymesh/ui"],
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};
export default nextConfig;
