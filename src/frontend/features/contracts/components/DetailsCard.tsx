"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type {
  ContractDetail,
  ContractLink,
  ContractRate,
  MonthlyFee,
} from "@/shared/types/contract.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { Button } from "@/frontend/components/ui/Button";
import { PencilSquareIcon } from "@/frontend/lib/icons";
import { ContractCard, Facts, type Fact } from "./ContractCard";
import { ContractStateBadge } from "./ContractStateBadge";
import { formatRate, waterUnit } from "@/shared/utils/contract-rate";

const link = "link link-primary text-primary-text no-underline hover:underline";

export function DetailsCard({
  contract,
  onEdit,
}: {
  contract: ContractDetail;
  onEdit: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { currency, daysRemaining, state } = contract;
  const money = (minor: string) => formatLedgerMoney(minor, currency);
  const day = (value: string | null) => (value ? formatLedgerDate(value) : "—");
  const rate = (value: ContractRate | null, unit: string) =>
    value
      ? formatRate(value, unit) + (value.isDefault ? " " + t("conDefault") : "")
      : t("conNoRate");
  const editable =
    contract.can.manage &&
    (state === "active" ||
      state === "scheduled" ||
      (state === "expired" && !contract.movedOutOn));

  // Days are only counted while the contract runs.
  let days = "—";
  if (daysRemaining !== null && (state === "active" || state === "expired"))
    days =
      daysRemaining < 0
        ? t("conExpiredAgo", { days: String(-daysRemaining) })
        : t("conDays", { days: String(daysRemaining) });

  const dueDay = contract.dueDay ?? contract.defaultDueDay;
  const left: Fact[] = [
    [
      t("conTenant"),
      <Link
        key="tenant"
        className={link}
        href={`/${locale}/tenants/${encodeURIComponent(contract.tenantId)}/ledger`}
      >
        {contract.tenant}
      </Link>,
    ],
    [t("conProperty"), contract.property],
    [
      t("conRoom"),
      <span key="room">
        <Link className={link} href={`/${locale}/rooms`}>
          {contract.room}
        </Link>
        {contract.roomType && ` · ${contract.roomType}`}
      </span>,
    ],
    [
      t("conPeriod"),
      `${day(contract.startDate)} – ${
        contract.endDate ? day(contract.endDate) : t("conOpenEnded")
      }`,
    ],
    [t("conDaysRemaining"), days],
    [t("conCycle"), t("conMonthly")],
    [
      t("conDue"),
      dueDay
        ? t("conDueEvery", { day: String(dueDay) }) +
          (contract.dueDay ? "" : " " + t("conDefault"))
        : t("conDueAfter", { days: String(contract.defaultDueDays) }),
    ],
  ];
  const feeText = (row: MonthlyFee) =>
    formatLedgerMoney(row.amountMinor, row.currency) +
    (row.isDefault ? " " + t("conDefault") : "");
  // The contract's fee, else the property's, else 0.
  const fee = (label: string, kind: MonthlyFee["kind"]): Fact => {
    const row = contract.monthlyFees.find((item) => item.kind === kind);
    return [t(label), row ? feeText(row) : money("0")];
  };
  const fixedWater = contract.waterFeeMinor !== "0";
  const right: Fact[] = [
    [t("conRent"), money(contract.rentMinor)],
    [
      t("conWaterFee"),
      formatLedgerMoney(
        contract.waterFeeMinor,
        contract.currencies.waterFee ?? currency,
      ),
    ],
    fee("conInternetFee", "internet"),
    fee("conMaintenanceFee", "maintenance"),
    fee("conTrashFee", "trash"),
    ...contract.monthlyFees
      .filter(({ kind }) => kind === "other")
      .map((row): Fact => [row.description, feeText(row)]),
    [
      t("conDeposit"),
      contract.deposit ? money(contract.deposit.amountMinor) : "—",
    ],
    [t("conAdvance"), money(contract.advanceMinor)],
    [t("conElectricityRate"), rate(contract.electricityRate, "kWh")],
    // Water is a fixed fee or metered, never both.
    [
      t("conWaterRate"),
      fixedWater
        ? t("conFixedWater")
        : rate(contract.waterRate, waterUnit(contract.waterRate, t)),
    ],
    [
      t("conCreatedBy"),
      `${contract.createdBy ?? "—"} · ${day(contract.createdOn)}`,
    ],
  ];
  const chain = (key: string, other: ContractLink) => (
    <Link
      className={`${link} khmer-safe`}
      href={`/${locale}/contracts/${encodeURIComponent(other.id)}`}
    >
      {t(key, {
        reference: other.reference,
        date: formatLedgerDate(other.startDate),
      })}
    </Link>
  );
  return (
    <ContractCard
      title={t("conDetails")}
      actions={
        <>
          <ContractStateBadge state={state} />
          {editable && (
            <Button className="btn-ghost btn-sm h-9" onClick={onEdit}>
              <PencilSquareIcon aria-hidden="true" className="size-4" />
              {t("conEdit")}
            </Button>
          )}
        </>
      }
    >
      <div className="border-t border-base-300 p-4 sm:px-5">
        {(contract.renewedFrom || contract.renewedBy) && (
          <p className="flex flex-wrap gap-x-4 gap-y-1 pb-3 text-sm">
            {contract.renewedFrom &&
              chain(
                contract.renewedFrom.transferred
                  ? "conTransferredFrom"
                  : "conRenewedFrom",
                contract.renewedFrom,
              )}
            {contract.renewedBy &&
              chain(
                contract.renewedBy.transferred
                  ? "conTransferredTo"
                  : "conRenewedBy",
                contract.renewedBy,
              )}
          </p>
        )}
        <div className="grid gap-x-10 md:grid-cols-2">
          <Facts rows={left} />
          <div className="border-base-300 max-md:border-t">
            <Facts rows={right} />
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-base-300 pt-4 text-sm sm:grid-cols-3">
          {[
            [t("conMoveIn"), day(contract.startDate)],
            [t("conOccupantCount"), String(contract.occupantCount)],
            [t("conMoveOut"), day(contract.movedOutOn)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-secondary-text khmer-safe">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </ContractCard>
  );
}
