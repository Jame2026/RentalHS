import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { expect } from "playwright/test";

// Starts the built app against a test database and waits for the login page.
export async function startApp(url, port, env = {}) {
  const origin = "http://127.0.0.1:" + port;
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "tests/setup/server.ts", String(port)],
    {
      windowsHide: true,
      stdio: "inherit",
      env: {
        ...process.env,
        NODE_ENV: "production",
        DATABASE_URL: url,
        DEMO_MODE: "false",
        AUTH_URL: origin,
        AUTH_SECRET: randomBytes(32).toString("hex"),
        ...env,
      },
    },
  );
  try {
    await expect
      .poll(
        async () =>
          fetch(origin + "/en/login")
            .then((r) => r.status)
            .catch(() => 0),
        { timeout: 20000 },
      )
      .toBe(200);
  } catch (error) {
    server.kill();
    throw error;
  }
  return { origin, server };
}

export async function login(page, address, password, locale = "en") {
  await page.goto("/" + locale + "/login", { waitUntil: "networkidle" });
  await page.locator("[name=email]").fill(address);
  await page.locator("[name=password]").fill(password);
  await page
    .locator("form")
    .filter({ has: page.locator("input[type=password]") })
    .locator("button[type=submit]")
    .click();
}
