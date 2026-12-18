import { defineConfig } from "playwright/test";
import { randomBytes } from "node:crypto";

function server(port: number, demo: boolean) {
  const origin = `http://127.0.0.1:${port}`;
  return {
    command: `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p ${port}`,
    url: origin + "/en/login",
    reuseExistingServer: false,
    env: {
      DEMO_MODE: String(demo),
      AUTH_SECRET: randomBytes(32).toString("hex"),
      AUTH_URL: origin,
      AUTH_GITHUB_ID: "test-client",
      AUTH_GITHUB_SECRET: "test-secret",
      OWNER_GITHUB_ID: "123",
      DATABASE_URL: "postgresql://127.0.0.1:1/test_disabled",
    },
  };
}
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 2,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3147",
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  webServer: [server(3147, true), server(3148, false)],
  projects: [
    { name: "api", testDir: "./tests/integration/api" },
    {
      name: "authentication",
      testDir: "./tests/integration/authentication",
      use: { baseURL: "http://127.0.0.1:3148" },
    },
    { name: "e2e", testDir: "./tests/e2e" },
  ],
});
