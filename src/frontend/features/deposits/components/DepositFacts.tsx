"use client";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { DepositDetail } from "@/shared/types/deposit.types";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { Skeleton } from "@/frontend/components/ui/Skeleton";
import { depositKeys, depositsApi } from "../api/deposits.api";

// Always read again on opening: another user may have settled part of it.
export const useDeposit = (id: string) =>
  useQuery({
    queryKey: depositKeys.detail(id),
    queryFn: () => depositsApi.detail(id),
    staleTime: 0,
    gcTime: 0,
  });

export function DepositLoading({
  failed,
  onRetry,
  onClose,
}: {
  failed: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  const t = useTranslations();
  return (
    <>
      {failed ? (
        <Alert>
          <span className="khmer-safe">{t("depLoadError")}</span>
          <Button className="btn-sm" onClick={onRetry}>
            {t("depRetry")}
          </Button>
        </Alert>
      ) : (
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-6" />
          <Skeleton className="h-24" />
        </div>
      )}
      <div className="flex justify-end">
        <Button onClick={onClose}>{t("ledgerClose")}</Button>
      </div>
    </>
  );
}

// Who the deposit belongs to and how much of it is left.
export function DepositFacts({ deposit }: { deposit: DepositDetail }) {
  const t = useTranslations();
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg bg-base-200 p-4">
      <div className="min-w-0 text-sm">
        <p className="font-semibold khmer-safe">{deposit.tenant}</p>
        <p className="text-secondary-text khmer-safe">
          {deposit.contract} · {deposit.property} — {deposit.room}
        </p>
      </div>
      <div className="text-right">
        <p className="text-sm text-secondary-text khmer-safe">
          {t("depRemaining")}
        </p>
        <p className="text-xl font-semibold tabular-nums">
          {formatLedgerMoney(deposit.remainingMinor, deposit.currency)}
        </p>
      </div>
    </div>
  );
}
