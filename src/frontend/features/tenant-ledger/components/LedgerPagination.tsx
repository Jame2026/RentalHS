"use client";
import { useTranslations } from "next-intl";
import { ledgerPageSizes } from "@/shared/schemas/tenant-ledger.schema";

export function LedgerPagination({
  page,
  limit,
  total,
  showingKey = "ledgerShowing",
  onChange,
}: {
  page: number;
  limit: number;
  total: number;
  // Message naming the listed records; takes from, to and total.
  showingKey?: string;
  onChange: (change: { page?: number; limit?: number }) => void;
}) {
  const t = useTranslations();
  const pages = Math.max(1, Math.ceil(total / limit));
  const first = total ? (page - 1) * limit + 1 : 0;
  const last = Math.min(total, page * limit);
  return (
    <nav
      aria-label={t("ledgerPagination")}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-base-300 px-4 py-3 text-sm"
    >
      <p
        className="text-secondary-text tabular-nums khmer-safe"
        aria-live="polite"
      >
        {t(showingKey, {
          from: String(first),
          to: String(last),
          total: String(total),
        })}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-secondary-text">
          <span className="khmer-safe">{t("ledgerRowsPerPage")}</span>
          <select
            className="select select-sm h-9 w-20"
            value={limit}
            onChange={(event) =>
              onChange({ limit: Number(event.target.value), page: 1 })
            }
          >
            {ledgerPageSizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <div className="join">
          <button
            type="button"
            className="btn join-item btn-sm h-9"
            disabled={page <= 1}
            onClick={() => onChange({ page: page - 1 })}
          >
            {t("ledgerPrevious")}
          </button>
          <span className="btn join-item btn-sm btn-disabled h-9 tabular-nums !text-base-content">
            {t("ledgerPageOf", { page: String(page), pages: String(pages) })}
          </span>
          <button
            type="button"
            className="btn join-item btn-sm h-9"
            disabled={page >= pages}
            onClick={() => onChange({ page: page + 1 })}
          >
            {t("ledgerNext")}
          </button>
        </div>
      </div>
    </nav>
  );
}
