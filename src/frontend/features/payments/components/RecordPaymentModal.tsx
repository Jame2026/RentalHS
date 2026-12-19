"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { currencies } from "@/shared/constants/currencies";
import {
  paymentEntrySchema,
  paymentMethods,
  type PaymentEntry,
} from "@/shared/schemas/payment.schema";
import { localDate } from "@/shared/utils/date";
import { Modal } from "@/frontend/components/ui/Modal";
import { Button } from "@/frontend/components/ui/Button";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { Alert } from "@/frontend/components/ui/Alert";

const methodKeys = {
  cash: "methodCash",
  bank: "methodBank",
  khqr: "methodKhqr",
} as const;

// Validates the entry now. Payments are stored once G14 adds the ledger, so
// a valid submission only explains that nothing was recorded.
export function RecordPaymentModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations();
  const [pending, setPending] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PaymentEntry>({
    defaultValues: {
      invoiceNumber: "",
      currency: "USD",
      method: "cash",
      date: localDate(),
    },
    resolver: zodResolver(paymentEntrySchema),
  });
  const field = (name: keyof PaymentEntry) =>
    errors[name] ? "input-error select-error" : "";
  return (
    <Modal title={t("recordPayment")} onClose={onClose}>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={handleSubmit(() => setPending(true))}
      >
        <label className="grid gap-1">
          {t("invoiceNumber")}
          <Input
            className={field("invoiceNumber")}
            maxLength={32}
            aria-invalid={!!errors.invoiceNumber}
            {...register("invoiceNumber")}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1">
            {t("colAmount")}
            <Input
              className={field("amount")}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              aria-invalid={!!errors.amount}
              {...register("amount", { valueAsNumber: true })}
            />
          </label>
          <label className="grid gap-1">
            {t("currency")}
            <Select className="w-full" {...register("currency")}>
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1">
            {t("colMethod")}
            <Select className="w-full" {...register("method")}>
              {paymentMethods.map((method) => (
                <option key={method} value={method}>
                  {t(methodKeys[method])}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1">
            {t("colDate")}
            <Input
              className={field("date")}
              type="date"
              aria-invalid={!!errors.date}
              {...register("date")}
            />
          </label>
        </div>
        {Object.keys(errors).length > 0 && <Alert>{t("checkFields")}</Alert>}
        {pending && <Alert tone="info">{t("paymentsPending")}</Alert>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("close")}</Button>
          <Button type="submit" className="btn-payment">
            {t("recordPayment")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
