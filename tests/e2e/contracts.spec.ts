import { test, expect } from "../setup/browser";
import km from "../../messages/km/contracts.json";
import common from "../../messages/km/common.json";

test("contracts show localized availability and no owner details in the portal", async ({
  page,
}) => {
  await page.goto("/en/contracts");
  await expect(page.getByRole("heading", { name: "Contracts" })).toBeVisible();
  await page
    .getByRole("link", { name: "Dashboard", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await page.goto("/km/portal/contracts");
  await expect(page.getByRole("heading", { name: km.contracts })).toBeVisible();
  await expect(page.getByText(common.pending)).toBeVisible();
  await expect(page.getByText("Sok Dara")).toHaveCount(0);
  await expect(page.getByRole("navigation")).toHaveCount(0);
});
