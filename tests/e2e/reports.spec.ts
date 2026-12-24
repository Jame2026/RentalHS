import { expect, test } from "../setup/browser";

test("demo mode lists 13 closed reports, because it has no records", async ({
  page,
}) => {
  await page.goto("/en/reports");
  await expect(page.locator("main section")).toHaveCount(4);
  await expect(page.locator("main li")).toHaveCount(13);
  await expect(page.getByText("Coming soon")).toHaveCount(13);
  const report = await page.request.get("/api/v1/reports/vacant-rooms");
  expect(report.status()).toBe(404);
});
