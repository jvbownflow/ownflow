import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    hookTimeout: 30000,
    testTimeout: 30000,
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
      // Tests run in plain Node; neutralise the `server-only` import marker.
      "server-only": resolve(__dirname, "tests/stubs/server-only.ts"),
    },
  },
});
