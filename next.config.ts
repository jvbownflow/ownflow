import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // typedRoutes disabled: friction with dynamic redirect() targets. Revisit later.
};

export default nextConfig;
