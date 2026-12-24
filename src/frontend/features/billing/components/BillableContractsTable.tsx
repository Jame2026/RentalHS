"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Dropdown, dropdownItem } from "@/frontend/components/ui/Dropdown";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { EllipsisVerticalIcon } from "@/frontend/lib/icons";
import type {
  BillableContract,
  UtilityCharge,
} from "@/shared/types/billing.types";
import { localName } from "@/shared/utils/localized";
import type { BillingFilter } from "../types/billing.types";
import { formatMinor, formatUsage } from "../utils/billing-format";
import { BillingFilterTabs } from "./BillingFilterTabs";
import { BillingStatusBadge } from "./BillingStatusBadge";

export const isEligible = (row: BillableContract) => row.status === "unbilled";

function Utility({ charge }: { charge: UtilityCharge | null }) {
  const t = useTranslations();
  if (!charge) return <span className="text-muted">—</span>;
  return (
    <>
      <span className="block whitespace-nowrap">
        {formatUsage(charge.usage, charge.unit, t)}
      </span>
      <span className="block whitespace-nowrap text-xs text-secondary-text">
        {formatMinor(charge.sourceMinor, charge.sourceCurrency)}
      </span>
    </>
  );
}

type Props = {
  rows: BillableContract[];
  total: number;
  loading: boolean;
  filter: BillingFilter;
  counts: Record<BillingFilter, number>;
  onFilter: (filter: BillingFilter) => void;
  selected: ReadonlySet<string>;
  processing: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[], select: boolean) => void;
  onPreview: (row: BillableContract) => void;
  period: string;
  emptyMessage: string;
};

export function BillableContractsTable({
  rows,
  total,
  loading,
  filter,
  counts,
  onFilter,
  selected,
  processing,
  onToggle,
  onToggleAll,
  onPreview,
  period,
  emptyMessage,
}: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const all = useRef<HTMLInputElement>(null);
  const eligible = rows.filter(isEligible).map((row) => row.id);
  const chosen = eligible.filter((id) => selected.has(id)).length;
  useEffect(() => {
    if (all.current)
      all.current.indeterminate = chosen > 0 && chosen < eligible.length;
  }, [chosen, eligible.length]);
  const head =
    "caps bg-table-head px-3 py-3 text-left text-xs font-semibold text-secondary-text khmer-safe";
  const money = "px-3 py-3 text-right tabular-nums whitespace-nowrap";
  const sticky = "sticky z-[1] bg-base-100 group-hover:bg-base-200";
  return (
    <section
      className="panel min-w-0 overflow-hidden"
      aria-labelledby="billable-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 px-5 py-4">
        <h2 id="billable-title" className="text-base font-semibold khmer-safe">
          {t("billingContractsTitle", { count: total })}
        </h2>
        <BillingFilterTabs value={filter} counts={counts} onChange={onFilter} />
      </div>
      <div className="max-h-[70vh] overflow-auto">
        <table className="w-full min-w-[1080px] border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-[2]">
            <tr>
              <th scope="col" className={head + " sticky left-0 z-[3] w-11"}>
                <input
                  ref={all}
                  type="checkbox"
                  className="checkbox checkbox-sm rounded-[4px] checkbox-primary"
                  aria-label={t("billingSelectAll")}
                  disabled={!eligible.length}
                  checked={eligible.length > 0 && chosen === eligible.length}
                  onChange={(event) =>
                    onToggleAll(eligible, event.target.checked)
                  }
                />
              </th>
              <th
                scope="col"
                className={head + " sticky left-11 z-[3] min-w-44"}
              >
                {t("billingColTenant")}
              </th>
              <th scope="col" className={head}>
                {t("billingColStatus")}
              </th>
              <th scope="col" className={head + " min-w-40"}>
                {t("billingColRoom")}
              </th>
              <th scope="col" className={head + " text-right"}>
                {t("billingColRent")}
              </th>
              <th scope="col" className={head + " text-right"}>
                {t("billingColFees")}
              </th>
              <th scope="col" className={head + " text-right"}>
                {t("billingColElectricity")}
              </th>
              <th scope="col" className={head + " text-right"}>
                {t("billingColWater")}
              </th>
              <th scope="col" className={head + " text-right"}>
                {t("billingColCharges")}
              </th>
              <th scope="col" className={head + " text-right"}>
                {t("billingColTotal")}
              </th>
              <th scope="col" className={head + " text-right"}>
                <span className="sr-only">{t("billingColActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 5 }, (_, i) => (
                  <tr key={i}>
                    <td
                      colSpan={11}
                      className="border-b border-base-300 px-3 py-4"
                    >
                      <span className="skeleton block h-8 w-full" />
                    </td>
                  </tr>
                ))
              : rows.map((row) => {
                  const ready = isEligible(row);
                  const status = processing.has(row.id)
                    ? "processing"
                    : row.status;
                  const cell = "border-b border-base-300 align-middle";
                  const extra =
                    BigInt(row.chargesMinor) - BigInt(row.discountsMinor);
                  return (
                    <tr
                      key={row.id}
                      className="group transition-colors duration-150 hover:bg-base-200"
                    >
                      <td className={`${cell} ${sticky} left-0 px-3 py-3`}>
                        <input
                          type="checkbox"
                          className="checkbox checkbox-sm rounded-[4px] checkbox-primary"
                          aria-label={t("billingSelectContract", {
                            name: row.tenant || row.room,
                          })}
                          disabled={!ready || processing.size > 0}
                          checked={ready && selected.has(row.id)}
                          onChange={() => onToggle(row.id)}
                        />
                      </td>
                      <td className={`${cell} ${sticky} left-11 px-3 py-3`}>
                        <Link
                          href={`/${locale}/tenants/${row.roomId}`}
                          className="font-medium text-primary-text hover:underline khmer-safe"
                        >
                          {localName(row.tenant, row.tenantKm, locale) || "—"}
                        </Link>
                        <span className="block text-xs text-secondary-text">
                          {row.reference}
                        </span>
                      </td>
                      <td className={`${cell} px-3 py-3`}>
                        <BillingStatusBadge status={status} />
                        {row.issues.length > 0 && (
                          <span className="mt-1 block max-w-40 text-xs text-secondary-text khmer-safe">
                            {row.issues
                              .map((issue) => t("billingIssue_" + issue))
                              .join(", ")}
                          </span>
                        )}
                      </td>
                      <td className={`${cell} px-3 py-3`}>
                        <span className="block khmer-safe">{row.property}</span>
                        <span className="block text-xs text-secondary-text khmer-safe">
                          {row.floor} ·{" "}
                          {t("billingRoomLabel", { room: row.room })}
                        </span>
                      </td>
                      <td className={`${cell} ${money}`}>
                        {formatMinor(row.rentMinor, row.currency)}
                      </td>
                      <td className={`${cell} ${money}`}>
                        {formatMinor(row.feesMinor, row.currency)}
                      </td>
                      <td className={`${cell} ${money}`}>
                        <Utility charge={row.electricity} />
                      </td>
                      <td className={`${cell} ${money}`}>
                        <Utility charge={row.water} />
                      </td>
                      <td className={`${cell} ${money}`}>
                        {extra === 0n ? (
                          <span className="text-muted">—</span>
                        ) : (
                          formatMinor(extra, row.currency)
                        )}
                      </td>
                      <td className={`${cell} ${money} font-semibold`}>
                        {formatMinor(row.totalMinor, row.currency)}
                        {row.otherTotal && (
                          <span className="block text-xs font-normal text-secondary-text">
                            {formatMinor(
                              row.otherTotal.minor,
                              row.otherTotal.currency,
                            )}
                          </span>
                        )}
                      </td>
                      <td className={`${cell} px-2 py-3 text-right`}>
                        <Dropdown
                          strategy="fixed"
                          label={t("billingActionsFor", {
                            name: row.tenant || row.room,
                          })}
                          triggerClassName="btn btn-ghost btn-xs btn-square"
                          panelClassName="w-52"
                          trigger={
                            <EllipsisVerticalIcon
                              aria-hidden="true"
                              className="size-4"
                            />
                          }
                        >
                          {(close) => (
                            <>
                              <button
                                type="button"
                                className={dropdownItem}
                                onClick={() => {
                                  close();
                                  onPreview(row);
                                }}
                              >
                                {t("billingActionPreview")}
                              </button>
                              <Link
                                className={dropdownItem}
                                href={`/${locale}/contracts`}
                              >
                                {t("billingActionContract")}
                              </Link>
                              <Link
                                className={dropdownItem}
                                href={`/${locale}/meter-readings?period=${period}&room=${encodeURIComponent(row.roomId)}`}
                              >
                                {t("billingActionReadings")}
                              </Link>
                              <Link
                                className={dropdownItem}
                                href={`/${locale}/tenants/${row.roomId}`}
                              >
                                {t("billingActionTenant")}
                              </Link>
                              {row.invoice && (
                                <Link
                                  className={dropdownItem}
                                  href={`/${locale}/invoices?number=${encodeURIComponent(row.invoice.number)}`}
                                >
                                  {t("billingActionInvoice")}
                                </Link>
                              )}
                              <button
                                type="button"
                                className={dropdownItem}
                                onClick={() => {
                                  close();
                                  onPreview(row);
                                }}
                              >
                                {t("billingActionReview")}
                              </button>
                            </>
                          )}
                        </Dropdown>
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
        {!loading && !rows.length && (
          <div className="p-6">
            <EmptyState>{emptyMessage}</EmptyState>
          </div>
        )}
      </div>
    </section>
  );
}
