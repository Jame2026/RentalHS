"use client";
import { useTranslations } from "next-intl";
import type { LedgerRow } from "../types/tenant-ledger.types";
import { LedgerCard, LedgerTableRow } from "./LedgerTableRow";

const columns = [
  ["ledgerColDate", "w-[12%]", ""],
  ["ledgerColType", "w-[13%]", ""],
  ["ledgerColDescription", "w-[32%]", ""],
  ["ledgerColReference", "w-[13%]", ""],
  ["ledgerColDebit", "w-[10%]", "text-right"],
  ["ledgerColCredit", "w-[10%]", "text-right"],
  ["ledgerColBalance", "w-[10%]", "text-right"],
] as const;

export function LedgerTable({
  rows,
  loading,
  emptyText,
  onOpen,
}: {
  rows: LedgerRow[];
  loading: boolean;
  emptyText: string;
  onOpen: (row: LedgerRow) => void;
}) {
  const t = useTranslations();
  if (loading && !rows.length)
    return (
      <div className="grid gap-3 p-4" aria-busy="true">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className="skeleton h-8 w-full" />
        ))}
      </div>
    );
  if (!rows.length)
    return (
      <p className="px-4 py-12 text-center text-sm text-secondary-text khmer-safe">
        {emptyText}
      </p>
    );
  return (
    <div aria-busy={loading}>
      <ul className="md:hidden">
        {rows.map((row) => (
          <LedgerCard key={row.id} row={row} onOpen={onOpen} />
        ))}
      </ul>
      <div className="hidden max-h-[70vh] overflow-auto md:block">
        <table className="table w-full min-w-[860px] table-fixed text-sm">
          <caption className="sr-only">{t("ledgerTitle")}</caption>
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-secondary-text dark:bg-base-200">
            <tr>
              {columns.map(([key, width, align]) => (
                <th
                  key={key}
                  scope="col"
                  className={`caps font-semibold ${width} ${align} khmer-safe`}
                >
                  {t(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <LedgerTableRow key={row.id} row={row} onOpen={onOpen} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
