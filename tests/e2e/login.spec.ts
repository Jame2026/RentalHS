import { test, expect } from "../setup/browser";

test("signed-out owners see GitHub login and recovery options", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:3148/en/dashboard");
  await expect(page).toHaveURL(/\/en\/login$/);
  await expect(
    page.getByRole("button", { name: "Sign in with GitHub" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(
    page.getByRole("link", { name: "Reset your GitHub password" }),
  ).toHaveAttribute("href", "https://github.com/password_reset");
});
test("demo home redirects and unknown locales show the error page", async ({
  page,
}) => {
  await page.goto("/en");
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await page.goto("/fr/dashboard");
  await expect(page.getByText(/404 ·/)).toBeVisible();
});
