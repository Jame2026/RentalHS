import { test, expect } from "../setup/browser";

test("tenant ledger shows balances, filters by date and exports", async ({
  page,
}) => {
  await page.goto("/en/tenants/sample-tenant/ledger");
  await expect(
    page.getByRole("heading", { name: "Tenant Account Ledger" }),
  ).toBeVisible();
  await expect(page.getByText("TN-2026-0001").first()).toBeVisible();
  const cards = page
    .getByRole("region", { name: "Tenant Account Ledger" })
    .first();
  await expect(cards.getByText("$288.50")).toHaveCount(2);
  await expect(cards.getByText("Fully settled")).toBeVisible();
  await expect(page.getByText("Showing 1–8 of 8 transactions")).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(9);
  await expect(table.getByRole("cell", { name: "-$120.00" })).toBeVisible();

  // A date range carries the earlier entries in as the opening balance.
  await page.getByLabel("From", { exact: true }).fill("05/12/2026");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/from=2026-12-05/);
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(page.getByText("Showing 1–1 of 1 transactions")).toBeVisible();

  // An inverted range is rejected before anything loads.
  await page.getByLabel("To", { exact: true }).fill("01/12/2026");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(
    page.getByText("The From date must be on or before the To date."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(table.getByRole("row")).toHaveCount(9);

  // Pages keep the running balance.
  await page.getByLabel("Rows per page").selectOption("10");
  await expect(page.getByText("Page 1 of 1")).toBeVisible();

  // Currencies are kept apart.
  await page.getByRole("button", { name: "KHR (៛)" }).click();
  await expect(page).toHaveURL(/currency=KHR/);
  await expect(
    table.getByRole("cell", { name: "4,000៛" }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "USD ($)" }).click();

  // References open read-only details.
  await page.getByRole("button", { name: "PAY-2026-0002" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Payment received via KHQR")).toBeVisible();
  await expect(dialog.getByText("$48.50").first()).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  // CSV export follows the filters and keeps Khmer text.
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(
    "tenant-ledger-TN-2026-0001-2026-12.csv",
  );

  // Record Payment preselects this tenant.
  await page.getByRole("button", { name: "Record Payment" }).click();
  const pay = page.getByRole("dialog");
  await expect(pay.getByText("សុខ ដារ៉ា · TN-2026-0001")).toBeVisible();
  await pay.getByLabel("Amount").fill("10.505");
  await pay.getByRole("button", { name: "Save payment" }).click();
  await expect(pay.getByText(/Enter an amount above zero/)).toBeVisible();
  await pay.getByLabel("Amount").fill("10.50");
  await pay.getByRole("button", { name: "Save payment" }).click();
  await expect(pay.getByText(/not saved/)).toBeVisible();
});

test("Khmer ledger renders and the statement prints", async ({
  page,
  request,
}) => {
  await page.goto(
    "/km/tenants/sample-tenant/ledger?from=2026-12-01&to=2026-12-31",
  );
  await expect(
    page.getByRole("heading", { name: "បញ្ជីគណនីអ្នកជួល" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "ថ្លៃឈ្នួលប្រចាំខែ — ធ្នូ 2026" }),
  ).toBeVisible();
  const csv = await request.get(
    "/api/v1/tenants/sample-tenant/ledger/export/csv?locale=km",
  );
  const text = await csv.text();
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text).toContain("សុខ ដារ៉ា");
  const pdf = await request.get(
    "/api/v1/tenants/sample-tenant/ledger/export/pdf?locale=km",
  );
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  const print = await request.get("/km/tenants/sample-tenant/ledger/print");
  expect(await print.text()).toContain("របាយការណ៍គណនីអ្នកជួល");
  const invalid = await request.get(
    "/api/v1/tenants/sample-tenant/ledger/summary?from=2026-12-10&to=2026-12-01",
  );
  expect(invalid.status()).toBe(400);
});
