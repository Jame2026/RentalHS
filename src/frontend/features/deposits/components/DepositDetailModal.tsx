"use client";
import { useTranslations } from "next-intl";
import type { DepositTransactionRow } from "@/shared/types/deposit.types";
import {
  formatLedgerDate,
  formatLedgerMoney,
} from "@/shared/utils/ledger-text";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { Modal } from "@/frontend/components/ui/Modal";
import { ArrowUturnLeftIcon } from "@/frontend/lib/icons";
import { DepositFacts, DepositLoading, useDeposit } from "./DepositFacts";
import { DepositStatusBadge } from "./DepositStatusBadge";
import { settlements, type SettlementType } from "./settlements";

export function DepositDetailModal({
  id,
  onClose,
  onSettle,
  onVoid,
  onReverse,
}: {
  id: string;
  onClose: () => void;
  onSettle: (type: SettlementType) => void;
  onVoid: () => void;
  onReverse: (transaction: DepositTransactionRow) => void;
}) {
  const t = useTranslations();
  const query = useDeposit(id);
  const deposit = query.data;
  const title = t("depDetails");
  if (!deposit)
    return (
      <Modal title={title} onClose={onClose}>
        <DepositLoading
          failed={query.isError}
          onRetry={() => void query.refetch()}
          onClose={onClose}
        />
      </Modal>
    );
  const money = (minor: string) => formatLedgerMoney(minor, deposit.currency);
  const settled = deposit.amountMinor !== deposit.remainingMinor;
  const facts: [string, string | null][] = [
    ["depColAmount", money(deposit.amountMinor)],
    ["depColReceived", formatLedgerDate(deposit.receivedOn)],
    ["depMethod", deposit.method && t("ledgerMethod_" + deposit.method)],
    ["depReference", deposit.reference],
    ["depColApplied", money(deposit.appliedMinor)],
    ["depColRefunded", money(deposit.refundedMinor)],
    ["depColForfeited", money(deposit.forfeitedMinor)],
    ["depRecordedBy", deposit.recordedBy],
    ["depNotes", deposit.notes],
  ];
  return (
    <Modal title={title} onClose={onClose} className="max-w-3xl">
      <DepositFacts deposit={deposit} />
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-secondary-text khmer-safe">
            {t("depColStatus")}
          </dt>
          <dd>
            <DepositStatusBadge status={deposit.status} />
          </dd>
        </div>
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-secondary-text khmer-safe">{t(label)}</dt>
            <dd className="break-words font-medium tabular-nums khmer-safe">
              {value || "—"}
            </dd>
          </div>
        ))}
      </dl>
      <section className="grid gap-2">
        <h3 className="text-base khmer-safe">{t("depHistory")}</h3>
        {deposit.transactions.length ? (
          <ul className="divide-y divide-base-300 rounded-lg border border-base-300">
            {deposit.transactions.map((item) => (
              <Transaction
                key={item.id}
                item={item}
                amount={money(item.amountMinor)}
                onReverse={
                  deposit.canManage &&
                  !item.reversed &&
                  !item.reversalOf &&
                  item.type !== "voided"
                    ? () => onReverse(item)
                    : undefined
                }
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary-text khmer-safe">
            {t("depNoHistory")}
          </p>
        )}
      </section>
      <div className="flex flex-wrap justify-end gap-2">
        {deposit.canManage && !settled && (
          <Button
            className="btn-ghost mr-auto text-error-text"
            onClick={onVoid}
          >
            {t("depVoid")}
          </Button>
        )}
        <Button onClick={onClose}>{t("ledgerClose")}</Button>
        {deposit.canManage &&
          deposit.remainingMinor !== "0" &&
          settlements.map(({ type, label }) => (
            <Button
              key={type}
              className="btn-primary btn-outline"
              onClick={() => onSettle(type)}
            >
              {t(label)}
            </Button>
          ))}
      </div>
    </Modal>
  );
}

function Transaction({
  item,
  amount,
  onReverse,
}: {
  item: DepositTransactionRow;
  amount: string;
  onReverse?: () => void;
}) {
  const t = useTranslations();
  const name = t("depType_" + item.type);
  const facts = [
    formatLedgerDate(item.date),
    item.invoice,
    item.payment,
    item.method && t("ledgerMethod_" + item.method),
    item.reference,
    item.recordedBy,
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <p className="font-medium khmer-safe">
          {item.reversalOf ? t("depReversalOf", { type: name }) : name}
          {item.reversed && (
            <Badge tone="neutral" className="ml-2 align-middle">
              {t("ledgerReversed")}
            </Badge>
          )}
        </p>
        <p className="text-secondary-text tabular-nums khmer-safe">
          {facts.join(" · ")}
        </p>
        {item.reason && (
          <p className="break-words khmer-safe">
            {t("depReason")}: {item.reason}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <span className="font-semibold tabular-nums">
          {item.reversalOf ? "+" : "−"}
          {amount}
        </span>
        {onReverse && (
          <Button
            className="btn-ghost btn-sm h-9"
            aria-label={t("depReverseItem", { type: name, amount })}
            onClick={onReverse}
          >
            <ArrowUturnLeftIcon aria-hidden="true" className="size-4" />
            {t("depReverse")}
          </Button>
        )}
      </div>
    </li>
  );
}
