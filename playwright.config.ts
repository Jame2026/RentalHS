import { defineConfig } from "playwright/test";
import { randomBytes } from "node:crypto";

function server(port: number, demo: boolean, target: "api" | "e2e") {
  const origin = `http://127.0.0.1:${port}`;
  return {
    command:
      target === "api"
        ? "node --import tsx src/backend/server/index.ts"
        : `node --import tsx tests/setup/server.ts ${port}`,
    url: origin + (target === "api" ? "/api/health" : "/en/login"),
    reuseExistingServer: false,
    env: {
      NODE_ENV: "production",
      API_HOST: "127.0.0.1",
      API_PORT: String(port),
      DEMO_MODE: String(demo),
      AUTH_SECRET: randomBytes(32).toString("hex"),
      AUTH_URL: origin,
      AUTH_GITHUB_ID: "test-client",
      AUTH_GITHUB_SECRET: "test-secret",
      OWNER_GITHUB_ID: "123",
      DATABASE_URL: "postgresql://127.0.0.1:1/test_disabled",
      // Never the mail server from .env, so no test can send an email.
      SMTP_HOST: "",
    },
  };
}
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 2,
  reporter: "list",
  use: {
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "api",
      testDir: "./tests/integration/api",
      webServer: server(3247, true, "api"),
      use: { baseURL: "http://127.0.0.1:3247" },
    },
    {
      name: "authentication",
      testDir: "./tests/integration/authentication",
      webServer: server(3248, false, "api"),
      use: { baseURL: "http://127.0.0.1:3248" },
    },
    {
      name: "e2e",
      testDir: "./tests/e2e",
      webServer: [server(3147, true, "e2e"), server(3148, false, "e2e")],
      use: { baseURL: "http://127.0.0.1:3147" },
    },
  ],
});
