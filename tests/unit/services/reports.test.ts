import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, test } from "vitest";
import {
  mayOpenReport,
  reportGroups,
  reports,
} from "@/shared/constants/reports";
import { readReportFilters } from "@/shared/schemas/report.schema";
import type { PropertyRole } from "@/shared/constants/permissions";
import type { ReportColumn } from "@/shared/types/report.types";
import { daysTone, reportDetail } from "@/shared/utils/report-text";
import { reportCsv } from "@/backend/modules/reports/report.export";
import { reportSources } from "@/backend/modules/reports/report.sources";
import { ReportsPage } from "@/frontend/features/reports/ReportsPage";
import messages from "../../../messages/en/reports.json";

const perGroup = (role: PropertyRole) =>
  reportGroups
    .map(
      ({ key }) =>
        reports.filter(
          (report) => report.group === key && mayOpenReport(report, [role]),
        ).length,
    )
    .filter(Boolean);
const render = (cards: typeof reports) =>
  renderToStaticMarkup(
    // The provider's type wants children among its props.
    // eslint-disable-next-line react/no-children-prop
    createElement(NextIntlClientProvider, {
      locale: "en",
      messages,
      timeZone: "Asia/Phnom_Penh",
      children: createElement(ReportsPage, { reports: cards }),
    }),
  );

describe("report list", () => {
  test("owners and managers have 13 reports in 4 groups, staff have 4", () => {
    expect(perGroup("owner")).toEqual([4, 3, 3, 3]);
    expect(perGroup("manager")).toEqual([4, 3, 3, 3]);
    expect(perGroup("staff")).toEqual([1, 3]);
    expect(mayOpenReport(reports[0], [])).toBe(false);
  });

  test("keys and routes are unique, and a ready report has a query", () => {
    for (const field of ["key", "route"] as const)
      expect(new Set(reports.map((row) => row[field])).size).toBe(
        reports.length,
      );
    for (const report of reports.filter((row) => row.ready))
      expect(reportSources[report.key], report.key).toBeDefined();
    expect(reports.filter((row) => row.ready).map((row) => row.key)).toEqual([
      "tenant-masterlist",
      "current-tenants",
      "tenant-ledger",
      "contract-expiration",
      "vacant-rooms",
      "room-occupancy",
      "room-assignment-history",
      "monthly-billing",
      "rental-income",
      "security-deposits",
      "collections",
      "outstanding-balances",
      "overdue-payments",
    ]);
  });

  test("setting ready to true turns the card into a link", () => {
    const report = reports[4];
    const closed = render([{ ...report, ready: false }]);
    expect(closed).toContain("Coming soon");
    expect(closed).not.toContain("<a ");
    const open = render([{ ...report, ready: true }]);
    expect(open).not.toContain("Coming soon");
    expect(open).toContain('href="/en/reports/vacant-rooms"');
  });
});

describe("report filters", () => {
  const read = (key: string, params: Record<string, string>) =>
    readReportFilters(
      reports.find((report) => report.key === key)!,
      params,
      "2026-12-24",
    );

  test("keep the report's own filters and refuse wrong ones", () => {
    const dates = { from: "2026-12-01", to: "2026-12-24" };
    expect(read("tenant-ledger", { ...dates, month: "x", page: "2" })).toEqual(
      dates,
    );
    expect(
      read("tenant-ledger", { from: "2026-12-25", to: "2026-12-24" }),
    ).toBe(null);
    expect(read("tenant-ledger", { from: "2026-02-30" })).toBe(null);
    expect(read("overdue-payments", { overdue: "31-60" })).toEqual({
      overdue: "31-60",
    });
    expect(read("overdue-payments", { overdue: "7" })).toBe(null);
  });

  test("the assignment history starts with this year", () => {
    expect(read("room-assignment-history", {})).toEqual({
      from: "2026-01-01",
      to: "2026-12-24",
    });
    expect(read("room-assignment-history", { from: "2026-12-25" })).toBe(null);
  });

  test("months start with a useful default", () => {
    expect(read("monthly-billing", {})).toEqual({ month: "2026-12" });
    expect(read("rental-income", {})).toEqual({
      fromMonth: "2026-01",
      toMonth: "2026-12",
    });
    expect(read("rental-income", { fromMonth: "2027-01" })).toBe(null);
  });
});

test("details and days are written out in both languages", () => {
  const term = { detail: "term", months: "12", days: "365" };
  expect(reportDetail(term, "en")).toBe("12-month contract");
  expect(reportDetail(term, "km")).toBe("កិច្ចសន្យា 12 ខែ");
  const stay = { detail: "stay", months: "0", days: "1" };
  expect(reportDetail(stay, "en")).toBe("Stayed 1 day");
  const rent = {
    detail: "rent",
    oldRent: "8000",
    oldCurrency: "USD",
    newRent: "12000",
    newCurrency: "USD",
  };
  expect(reportDetail(rent, "en")).toBe("Rent $80.00 → $120.00");
  expect(reportDetail({ detail: null }, "en")).toBe(null);
  expect([0, 30, 31, 90, 91].map(daysTone)).toEqual([
    "neutral",
    "neutral",
    "warning",
    "warning",
    "error",
  ]);
});

test("CSV has a BOM, plain numbers and no formulas", () => {
  const label = (en: string) => ({ en, km: en });
  const columns: ReportColumn[] = [
    { key: "date", label: label("Date"), type: "date" },
    { key: "tenant", kmKey: "tenantKm", label: label("Tenant"), type: "text" },
    { key: "amount", label: label("Amount"), type: "money", khr: true },
  ];
  const row = (tenant: string, amount: string) => ({
    date: "2026-12-24",
    tenant,
    tenantKm: "សុខ ដារ៉ា",
    amount,
    amountKhr: "5000000",
  });
  const rows = [
    row("=1+1", "125000"),
    row("+855", "-50"),
    row("-x", "0"),
    row("@a", "1"),
    row('Sok, "Dara"', "1"),
  ];
  const text = reportCsv({ columns, rows }, "en");
  expect([...new TextEncoder().encode(text).slice(0, 3)]).toEqual([
    0xef, 0xbb, 0xbf,
  ]);
  expect(text.slice(1).trimEnd().split("\r\n")).toEqual([
    "Date,Tenant,Amount (USD),Amount (KHR)",
    "2026-12-24,'=1+1,1250.00,5000000",
    "2026-12-24,'+855,-0.50,5000000",
    "2026-12-24,'-x,0.00,5000000",
    "2026-12-24,'@a,0.01,5000000",
    '2026-12-24,"Sok, ""Dara""",0.01,5000000',
  ]);
  expect(reportCsv({ columns, rows }, "km")).toContain("សុខ ដារ៉ា");
});

describe("report source invariants", () => {
  const scope = {
    propertyIds: ["prop_1"],
    ledgerIds: ["prop_1"],
    filters: { from: "2026-01-01", to: "2026-12-31", fromMonth: "2026-01", toMonth: "2026-12", month: "2026-12" },
    today: "2026-12-31",
  };

  test("every ready report has a valid default sort column and valid total keys", () => {
    for (const report of reports.filter((row) => row.ready)) {
      const source = reportSources[report.key];
      const columnKeys = source.columns.map((c) => c.key);
      const sortCol = source.columns.find((c) => c.key === source.sort.column);
      expect(sortCol, `${report.key} sort column`).toBeDefined();
      expect(sortCol?.fixed, `${report.key} sort not fixed`).toBeFalsy();
      for (const totalKey of Object.keys(source.totals)) {
        expect(columnKeys, `${report.key} total ${totalKey}`).toContain(totalKey);
      }
      if (source.newestFirst) {
        expect(source.newestFirst).toMatch(/^[a-z][a-zA-Z]*$/);
      }
    }
  });

  test("all monetary reports warn in both languages when KHR rates are missing", () => {
    for (const report of reports.filter((row) => row.ready)) {
      const source = reportSources[report.key];
      const hasMoney = source.columns.some((c) => c.type === "money");
      if (!hasMoney) continue;
      const warnings = source.warnings ?? [];
      expect(warnings.length, `${report.key} warnings`).toBeGreaterThan(0);
      expect(
        warnings.some(
          (w) =>
            w.text.en.toLowerCase().includes("exchange rate") &&
            w.text.km.includes("អត្រាប្តូរប្រាក់"),
        ),
        `${report.key} exchange rate warning`,
      ).toBe(true);
    }
  });

  test("staff-accessible current-tenants exposes no money or email columns", () => {
    const source = reportSources["current-tenants"];
    expect(source.columns.some((c) => c.type === "money")).toBe(false);
    expect(source.columns.some((c) => c.key === "email")).toBe(false);
  });

  test("rental-income aggregates per invoice without collapsing duplicates, collections excludes deposits", () => {
    const rentalSql = reportSources["rental-income"].query(scope).strings.join(" ");
    expect(rentalSql).not.toMatch(/GROUP BY 1,\s*i\.currency/i);

    const collectionsSql = reportSources.collections.query(scope).strings.join(" ");
    expect(collectionsSql).toContain("use_type = 'security_deposit'");
    expect(collectionsSql).toContain("NOT EXISTS");
  });
});
