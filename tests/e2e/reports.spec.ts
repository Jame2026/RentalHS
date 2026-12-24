import { expect, test } from "../setup/browser";

test("a production build lists 13 reports and hides the sample", async ({
  page,
}) => {
  await page.goto("/en/reports");
  await expect(page.locator("main section")).toHaveCount(4);
  await expect(page.locator("main li")).toHaveCount(13);
  const sample = await page.request.get("/api/v1/reports/sample");
  expect(sample.status()).toBe(404);
});
