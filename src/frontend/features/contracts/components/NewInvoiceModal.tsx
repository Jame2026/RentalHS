"use client";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type {
  ContractActionResult,
  ContractDetail,
} from "@/shared/types/contract.types";
import { localDate } from "@/shared/utils/date";
import { formatUsage } from "@/frontend/features/billing/utils/billing-format";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Skeleton } from "@/frontend/components/ui/Skeleton";
import { contractsApi } from "../api/contracts.api";
import { Facts, type Fact } from "./ContractCard";
import { FormEnd } from "./ContractFormParts";

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

// One month's invoice from the contract's terms. A month already billed links
// to its invoice instead of making a second one.
export function NewInvoiceModal({
  contract,
  onClose,
  onSaved,
}: {
  contract: ContractDetail;
  onClose: () => void;
  onSaved: (result: ContractActionResult) => void;
}) {
  const t = useTranslations();
  const { currency } = contract;
  const lastMonth = contract.endDate?.slice(0, 7);
  const [period, setPeriod] = useState(() => {
    const month = localDate().slice(0, 7);
    return lastMonth && lastMonth < month ? lastMonth : month;
  });
  const preview = useQuery({
    queryKey: ["contract-invoice", contract.id, period],
    queryFn: () => contractsApi.invoicePreview(contract.id, period),
    enabled: monthPattern.test(period),
    staleTime: 0,
    gcTime: 0,
  });
  const save = useMutation({
    mutationFn: (total: string) =>
      contractsApi.createInvoice(contract.id, period, total),
    onSuccess: onSaved,
  });
  const bill = preview.data?.contract;
  const ready = bill?.status === "unbilled";

  const rows: Fact[] = [];
  if (bill) {
    const add = (label: string, minor: string, note = "") => {
      if (minor !== "0")
        rows.push([t(label) + note, formatLedgerMoney(minor, currency)]);
    };
    add("conRent", bill.rentMinor);
    add("conFees", bill.feesMinor);
    for (const name of ["electricity", "water"] as const) {
      const charge = bill[name];
      if (charge)
        add(
          "ledgerType_" + name,
          charge.amountMinor,
          ` (${formatUsage(charge.usage, charge.unit, t)})`,
        );
    }
    add("conOtherCharges", bill.chargesMinor);
    add("conDiscounts", bill.discountsMinor);
    rows.push([t("conTotal"), formatLedgerMoney(bill.totalMinor, currency)]);
  }

  return (
    <Modal title={t("conNewInvoice")} onClose={onClose} className="max-w-md">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && bill) save.mutate(bill.totalMinor);
        }}
      >
        <FormField label={t("conInvoiceMonth")}>
          {(field) => (
            <Input
              required
              type="month"
              min={contract.startDate.slice(0, 7)}
              max={lastMonth}
              value={period}
              onChange={(event) => {
                save.reset();
                setPeriod(event.target.value);
              }}
              {...field}
            />
          )}
        </FormField>
        {preview.isFetching && <Skeleton className="h-28" />}
        {preview.isError && !preview.isFetching && (
          <Alert>
            <span className="khmer-safe">{t("conLoadError")}</span>
            <Button className="btn-sm" onClick={() => void preview.refetch()}>
              {t("depRetry")}
            </Button>
          </Alert>
        )}
        {preview.data && !preview.isFetching && (
          <>
            {!bill && <Alert tone="info">{t("conInvoiceOutside")}</Alert>}
            {bill?.invoice && (
              <Alert tone="info">
                <span className="khmer-safe">
                  {t("conInvoiceExists", { number: bill.invoice.number })}
                </span>
                <a
                  className="btn btn-sm"
                  href={`/api/v1/invoices/${encodeURIComponent(bill.invoice.id)}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("conInvoiceOpen")}
                </a>
              </Alert>
            )}
            {bill && !bill.invoice && !ready && (
              <Alert>{t("conInvoiceMissing")}</Alert>
            )}
            {ready && <Facts rows={rows} />}
          </>
        )}
        <FormEnd
          error={save.error}
          pending={save.isPending}
          disabled={!ready || preview.isFetching}
          submitLabel={t("conInvoiceCreate")}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}
