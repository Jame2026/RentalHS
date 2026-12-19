import { describe, expect, it } from "vitest";
import {
  allocate,
  balanceStatus,
  compareEntries,
  csvField,
  decimalString,
  parseAmount,
  runningBalances,
  safeCell,
  totals,
} from "./tenant-ledger.calculator";
import { sampleEntries } from "./tenant-ledger.sample";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";

const usd = sampleEntries.filter((entry) => entry.currency === "USD");
const entry = (debit: number, credit: number) => ({
  debitMinor: BigInt(debit),
  creditMinor: BigInt(credit),
});

describe("tenant ledger calculator", () => {
  it("reproduces the reference ledger: $288.50 each side, settled", () => {
    const rows = runningBalances(0n, usd);
    expect(rows.map((row) => row.balanceMinor)).toEqual([
      12000n,
      0n,
      -12000n,
      0n,
      500n,
      4250n,
      4850n,
      0n,
    ]);
    const sum = totals(0n, usd);
    expect(sum).toMatchObject({
      debit: 28850n,
      credit: 28850n,
      ending: 0n,
      status: "settled",
    });
  });

  it("debits raise and credits lower the balance", () => {
    expect(runningBalances(0n, [entry(500, 0)])[0].balanceMinor).toBe(500n);
    expect(runningBalances(500n, [entry(0, 700)])[0].balanceMinor).toBe(-200n);
  });

  it("reports outstanding, settled and advance credit", () => {
    expect(balanceStatus(1n)).toBe("outstanding");
    expect(balanceStatus(0n)).toBe("settled");
    expect(balanceStatus(-1n)).toBe("credit");
  });

  it("carries the opening balance into the ending balance", () => {
    const sum = totals(1000n, [entry(250, 0), entry(0, 1500)]);
    expect(sum.ending).toBe(-250n);
    expect(sum.status).toBe("credit");
  });

  it("keeps balances continuous across pages", () => {
    const all = runningBalances(0n, usd);
    for (const size of [1, 3, 5]) {
      for (let skip = 0; skip < usd.length; skip += size) {
        const carried = totals(0n, usd.slice(0, skip)).ending;
        const page = runningBalances(carried, usd.slice(skip, skip + size));
        page.forEach((row, index) =>
          expect(row.balanceMinor).toBe(all[skip + index].balanceMinor),
        );
      }
    }
  });

  it("orders same-day entries by posting sequence, then id", () => {
    const rows = [
      { date: "2026-12-01", sequence: 2n, id: "b" },
      { date: "2026-12-01", sequence: 1n, id: "z" },
      { date: "2026-11-30", sequence: 9n, id: "y" },
      { date: "2026-12-01", sequence: 2n, id: "a" },
    ].sort(compareEntries);
    expect(rows.map((row) => row.id)).toEqual(["y", "z", "a", "b"]);
  });

  it("parses and prints amounts exactly", () => {
    expect(parseAmount("168.5", "USD")).toBe(16850n);
    expect(parseAmount("674000", "KHR")).toBe(674000n);
    expect(() => parseAmount("1.001", "USD")).toThrow();
    expect(() => parseAmount("1.5", "KHR")).toThrow();
    expect(decimalString(-12000n, "USD")).toBe("-120.00");
    expect(decimalString(5n, "USD")).toBe("0.05");
    expect(decimalString(674000n, "KHR")).toBe("674000");
    expect(formatLedgerMoney("-12000", "USD")).toBe("-$120.00");
    expect(formatLedgerMoney("674000", "KHR")).toBe("674,000៛");
    expect(formatLedgerMoney("123456789012345", "USD")).toBe(
      "$1,234,567,890,123.45",
    );
  });

  it("allocates oldest first and keeps the rest as advance credit", () => {
    const invoices = [
      { id: "a", dueMinor: 5000n },
      { id: "b", dueMinor: 0n },
      { id: "c", dueMinor: 3000n },
    ];
    expect(allocate(6000n, invoices)).toEqual({
      applied: [
        { id: "a", amountMinor: 5000n },
        { id: "c", amountMinor: 1000n },
      ],
      advance: 0n,
    });
    expect(allocate(10000n, invoices).advance).toBe(2000n);
    expect(allocate(2000n, invoices).applied).toEqual([
      { id: "a", amountMinor: 2000n },
    ]);
  });

  it("neutralizes spreadsheet formulas and escapes CSV", () => {
    expect(safeCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(safeCell("@SUM")).toBe("'@SUM");
    expect(safeCell("សុខ ដារ៉ា")).toBe("សុខ ដារ៉ា");
    expect(csvField('He said "hi", then left')).toBe(
      '"He said ""hi"", then left"',
    );
    expect(csvField("line\nbreak")).toBe('"line\nbreak"');
  });

  it("keeps USD and KHR apart", () => {
    const khr = sampleEntries.filter((row) => row.currency === "KHR");
    expect(totals(0n, khr)).toMatchObject({ debit: 4000n, credit: 4000n });
    expect(totals(0n, usd).debit).toBe(28850n);
  });
});
