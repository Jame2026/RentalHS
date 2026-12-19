"use client";
import { useTranslations } from "next-intl";
import type { LedgerRow } from "../types/tenant-ledger.types";
import {
  describeEntry,
  formatLedgerDate,
  formatLedgerMoney,
} from "../utils/ledger-format";

export function useLedgerText() {
  const t = useTranslations();
  return (key: string, values?: Record<string, string>) => t(key, values);
}

const amount = (minor: string, row: LedgerRow) =>
  minor === "0" ? (
    <span className="text-muted-text" aria-hidden="true">
      —
    </span>
  ) : (
    formatLedgerMoney(minor, row.currency)
  );

function Reference({
  row,
  onOpen,
}: {
  row: LedgerRow;
  onOpen: (row: LedgerRow) => void;
}) {
  if (!row.reference) return <span className="text-muted-text">—</span>;
  return (
    <button
      type="button"
      className="link link-primary text-left font-medium no-underline hover:underline"
      onClick={() => onOpen(row)}
    >
      {row.reference}
    </button>
  );
}

function timestamp(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Phnom_Penh",
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function LedgerTableRow({
  row,
  onOpen,
}: {
  row: LedgerRow;
  onOpen: (row: LedgerRow) => void;
}) {
  const t = useTranslations();
  const text = useLedgerText();
  return (
    <tr className="hover:bg-slate-50 dark:hover:bg-base-200">
      <td
        className="whitespace-nowrap tabular-nums"
        title={timestamp(row.postedAt)}
      >
        {formatLedgerDate(row.date)}
      </td>
      <td className="text-xs text-secondary-text khmer-safe">
        {t("ledgerType_" + row.type)}
        {row.reversed && (
          <span className="badge badge-ghost badge-xs ml-1 align-middle">
            {t("ledgerReversed")}
          </span>
        )}
      </td>
      <td className="khmer-safe">{describeEntry(row, text)}</td>
      <td className="whitespace-nowrap">
        <Reference row={row} onOpen={onOpen} />
      </td>
      <td className="whitespace-nowrap text-right tabular-nums">
        {amount(row.debitMinor, row)}
      </td>
      <td className="whitespace-nowrap text-right tabular-nums">
        {amount(row.creditMinor, row)}
      </td>
      <td className="whitespace-nowrap text-right font-semibold tabular-nums">
        {formatLedgerMoney(row.balanceMinor, row.currency)}
      </td>
    </tr>
  );
}

// Phones get one card per entry with the running balance kept prominent.
export function LedgerCard({
  row,
  onOpen,
}: {
  row: LedgerRow;
  onOpen: (row: LedgerRow) => void;
}) {
  const t = useTranslations();
  const text = useLedgerText();
  const debit = row.debitMinor !== "0";
  return (
    <li className="grid gap-1 border-b border-base-300 px-4 py-3 last:border-0">
      <div className="flex items-baseline justify-between gap-3 text-xs text-secondary-text">
        <span className="tabular-nums">{formatLedgerDate(row.date)}</span>
        <span className="khmer-safe">{t("ledgerType_" + row.type)}</span>
      </div>
      <p className="text-sm khmer-safe">{describeEntry(row, text)}</p>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <Reference row={row} onOpen={onOpen} />
        <span className="tabular-nums">
          <span className="sr-only">
            {t(debit ? "ledgerColDebit" : "ledgerColCredit")}
          </span>
          {debit ? "+" : "−"}
          {formatLedgerMoney(
            debit ? row.debitMinor : row.creditMinor,
            row.currency,
          )}
        </span>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-secondary-text">{t("ledgerColBalance")}</span>
        <span className="font-semibold tabular-nums">
          {formatLedgerMoney(row.balanceMinor, row.currency)}
        </span>
      </div>
    </li>
  );
}
