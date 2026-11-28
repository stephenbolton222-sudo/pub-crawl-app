import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// On Windows, run tests with `npm test` (see scripts/vitest.mjs), not bare `npx vitest`.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
