import type {
  BalanceStatus,
  LedgerRow,
} from "../../../shared/types/tenant-ledger.types.ts";
import type { Currency } from "../../../shared/types/currency.types.ts";
import { minorDigits } from "./tenant-ledger.constants.ts";

// Every amount here is a BigInt in minor units. A positive balance is owed by
// the tenant; a negative balance is advance credit.

export function balanceStatus(balance: bigint): BalanceStatus {
  if (balance > 0n) return "outstanding";
  if (balance < 0n) return "credit";
  return "settled";
}

export type Posting = { debitMinor: bigint; creditMinor: bigint };

export const net = ({ debitMinor, creditMinor }: Posting) =>
  debitMinor - creditMinor;

// Running balance after each row, starting from the balance carried into the
// first row (the opening balance plus every earlier row in the range).
export function runningBalances<T extends Posting>(start: bigint, rows: T[]) {
  let balance = start;
  return rows.map((row) => {
    balance += net(row);
    return { ...row, balanceMinor: balance };
  });
}

export function totals(opening: bigint, rows: Posting[]) {
  let debit = 0n;
  let credit = 0n;
  for (const row of rows) {
    debit += row.debitMinor;
    credit += row.creditMinor;
  }
  const ending = opening + debit - credit;
  return { opening, debit, credit, ending, status: balanceStatus(ending) };
}

// Ordering: posting date, then posting sequence, then id. Same-day entries
// therefore keep the order in which they were posted.
export function compareEntries(
  a: { date: string; sequence: bigint; id: string },
  b: { date: string; sequence: bigint; id: string },
) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.sequence !== b.sequence) return a.sequence < b.sequence ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// "1234.5" in USD -> 123450n. Rejects more decimals than the currency allows.
export function parseAmount(value: string, currency: Currency) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) throw new RangeError("invalid amount");
  const digits = minorDigits[currency];
  const fraction = match[2] ?? "";
  if (fraction.length > digits) throw new RangeError("too many decimals");
  return BigInt(match[1] + fraction.padEnd(digits, "0"));
}

// Machine-readable decimal string: 12345n USD -> "123.45", -5n -> "-0.05".
export function decimalString(minor: bigint, currency: Currency) {
  const digits = minorDigits[currency];
  const negative = minor < 0n;
  const text = (negative ? -minor : minor).toString().padStart(digits + 1, "0");
  const whole = digits ? text.slice(0, -digits) : text;
  const fraction = digits ? "." + text.slice(-digits) : "";
  return (negative ? "-" : "") + whole + fraction;
}

// Allocates an amount to invoices oldest first. Returns per-invoice amounts
// and what is left over as advance credit.
export function allocate(
  amount: bigint,
  invoices: { id: string; dueMinor: bigint }[],
) {
  let remaining = amount;
  const applied: { id: string; amountMinor: bigint }[] = [];
  for (const invoice of invoices) {
    if (remaining <= 0n) break;
    if (invoice.dueMinor <= 0n) continue;
    const part = invoice.dueMinor < remaining ? invoice.dueMinor : remaining;
    applied.push({ id: invoice.id, amountMinor: part });
    remaining -= part;
  }
  return { applied, advance: remaining };
}

// Text cells that start with a formula trigger are prefixed with an
// apostrophe so spreadsheets show them as text.
export function safeCell(value: string) {
  return /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

export function csvField(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export type BalancedRow = Omit<LedgerRow, "balanceMinor"> & {
  balanceMinor: bigint;
};
