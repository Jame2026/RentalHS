"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import type {
  DepositActionResult,
  DepositTransactionRow,
} from "@/shared/types/deposit.types";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Modal } from "@/frontend/components/ui/Modal";
import { depositErrorKey, depositsApi } from "../api/deposits.api";
import { DepositFacts, DepositLoading, useDeposit } from "./DepositFacts";

// Reverses the given transaction, or voids the whole deposit without one.
// The text says what will happen, so the submit button is the confirmation.
export function DepositReasonModal({
  id,
  transaction,
  onClose,
  onSaved,
}: {
  id: string;
  transaction?: DepositTransactionRow;
  onClose: () => void;
  onSaved: (result: DepositActionResult) => void;
}) {
  const t = useTranslations();
  const query = useDeposit(id);
  const deposit = query.data;
  const [requestKey] = useState(() => crypto.randomUUID());
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ defaultValues: { reason: "" } });
  const save = useMutation({
    mutationFn: (form: { reason: string }) => {
      const input = { reason: form.reason.trim(), requestKey };
      return transaction
        ? depositsApi.reverse(id, transaction.id, input)
        : depositsApi.settle(id, { type: "voided", ...input });
    },
    onSuccess: onSaved,
  });
  const title = t(transaction ? "depReverseTitle" : "depVoid");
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
  const amount = formatLedgerMoney(
    transaction?.amountMinor ?? deposit.amountMinor,
    deposit.currency,
  );
  return (
    <Modal title={title} onClose={onClose}>
      <DepositFacts deposit={deposit} />
      <p className="khmer-safe">
        {!transaction
          ? t("depConfirm_voided", { amount })
          : transaction.type === "applied"
            ? t("depConfirm_reverseApplied", {
                amount,
                invoice: transaction.invoice ?? "",
              })
            : t("depConfirm_reverse", { amount })}
      </p>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={handleSubmit((form) => save.mutate(form))}
      >
        <FormField
          label={t("depReason")}
          error={errors.reason && t("depReasonRequired")}
        >
          {(field) => (
            <textarea
              required
              className="textarea w-full"
              rows={3}
              maxLength={500}
              {...field}
              {...register("reason", { validate: (value) => !!value.trim() })}
            />
          )}
        </FormField>
        {save.error && <Alert>{t(depositErrorKey(save.error))}</Alert>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button type="submit" className="btn-error" disabled={save.isPending}>
            {title}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
