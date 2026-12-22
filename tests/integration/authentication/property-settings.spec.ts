import { test, expect } from "playwright/test";
test("settings workbooks require login", async ({ request }) => {
  expect((await request.get("/api/properties/demo/export")).status()).toBe(401);
  expect((await request.post("/api/properties/import")).status()).toBe(401);
});
