import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // Keep test transforms out of Turbopack's node_modules watcher.
    fsModuleCachePath: fileURLToPath(
      new URL("./.next/cache/vitest", import.meta.url),
    ),
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "src/backend/modules/**/*.test.ts"],
    restoreMocks: true,
  },
});
