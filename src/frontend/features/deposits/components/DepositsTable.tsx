"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { DepositRow } from "@/shared/types/deposit.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { EyeIcon } from "@/frontend/lib/icons";
import { DepositStatusBadge } from "./DepositStatusBadge";
import { settlements, type SettlementType } from "./settlements";

const textColumns = [
  "depColTenant",
  "depColContract",
  "depColRoom",
  "depColReceived",
];
const moneyColumns = [
  ["depColAmount", "amountMinor"],
  ["depColApplied", "appliedMinor"],
  ["depColRefunded", "refundedMinor"],
  ["depColForfeited", "forfeitedMinor"],
] as const;

export function DepositsTable({
  rows,
  canManage,
  onView,
  onSettle,
}: {
  rows: DepositRow[];
  canManage: boolean;
  onView: (id: string) => void;
  onSettle: (id: string, type: SettlementType) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const heading = "caps whitespace-nowrap font-semibold khmer-safe";
  const action = "btn btn-ghost btn-square btn-sm size-9";
  return (
    <div className="overflow-x-auto">
      <table className="table min-w-[1120px] text-sm">
        <caption className="sr-only">{t("securityDeposits")}</caption>
        <thead className="bg-base-200 text-xs text-secondary-text">
          <tr>
            {textColumns.map((key) => (
              <th key={key} scope="col" className={heading}>
                {t(key)}
              </th>
            ))}
            {moneyColumns.map(([key]) => (
              <th key={key} scope="col" className={heading + " text-right"}>
                {t(key)}
              </th>
            ))}
            <th scope="col" className={heading}>
              {t("depColStatus")}
            </th>
            <th scope="col" className={heading}>
              {t("depColActions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="hover:bg-base-200">
              <td className="font-medium khmer-safe">
                <Link
                  className="link link-primary text-primary-text no-underline hover:underline"
                  href={`/${locale}/tenants/${encodeURIComponent(row.tenantId)}/ledger`}
                >
                  {row.tenant}
                </Link>
              </td>
              <td className="whitespace-nowrap">{row.contract}</td>
              <td className="khmer-safe">
                {row.property} — {row.room}
              </td>
              <td className="whitespace-nowrap tabular-nums">
                {formatLedgerDate(row.receivedOn)}
              </td>
              {moneyColumns.map(([key, field]) => (
                <td
                  key={key}
                  className="whitespace-nowrap text-right tabular-nums"
                >
                  {formatLedgerMoney(row[field], row.currency)}
                </td>
              ))}
              <td>
                <DepositStatusBadge status={row.status} />
              </td>
              <td>
                <div className="flex gap-1">
                  <button
                    type="button"
                    className={action}
                    title={t("depView")}
                    aria-label={t("depActionFor", {
                      action: t("depView"),
                      tenant: row.tenant,
                    })}
                    onClick={() => onView(row.id)}
                  >
                    <EyeIcon aria-hidden="true" className="size-5" />
                  </button>
                  {canManage &&
                    row.remainingMinor !== "0" &&
                    settlements.map(({ type, icon: Icon, label }) => (
                      <button
                        key={type}
                        type="button"
                        className={action}
                        title={t(label)}
                        aria-label={t("depActionFor", {
                          action: t(label),
                          tenant: row.tenant,
                        })}
                        onClick={() => onSettle(row.id, type)}
                      >
                        <Icon aria-hidden="true" className="size-5" />
                      </button>
                    ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
