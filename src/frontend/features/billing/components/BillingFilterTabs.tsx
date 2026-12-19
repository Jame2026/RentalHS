"use client";
import { useTranslations } from "next-intl";
import type { BillingFilter } from "../types/billing.types";

const filters: { value: BillingFilter; key: string }[] = [
  { value: "all", key: "billingFilterAll" },
  { value: "unbilled", key: "billingFilterUnbilled" },
  { value: "billed", key: "billingFilterBilled" },
];

export function BillingFilterTabs({
  value,
  counts,
  onChange,
}: {
  value: BillingFilter;
  counts: Record<BillingFilter, number>;
  onChange: (filter: BillingFilter) => void;
}) {
  const t = useTranslations();
  return (
    <div
      role="group"
      aria-label={t("billingFilterLabel")}
      className="inline-flex rounded-lg bg-base-200 p-1"
    >
      {filters.map((filter) => {
        const active = filter.value === value;
        return (
          <button
            key={filter.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(filter.value)}
            className={`rounded-md px-3 py-1 text-sm font-medium transition-colors duration-150 ${
              active
                ? "bg-base-100 text-base-content shadow-sm"
                : "text-secondary-text hover:text-base-content"
            }`}
          >
            {t(filter.key)}{" "}
            <span className="tabular-nums text-muted">
              {counts[filter.value]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
