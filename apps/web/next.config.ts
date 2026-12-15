import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@smartprint/shared", "@smartprint/database"],
  serverExternalPackages: ["@prisma/client"],
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "no-referrer" }
    ] }];
  }
};
export default config;
