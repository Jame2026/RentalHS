"use client";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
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
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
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
    control,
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
  return (
    <Modal title={t("recordPayment")} onClose={onClose}>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={handleSubmit(() => setPending(true))}
      >
        <FormField
          label={t("invoiceNumber")}
          error={errors.invoiceNumber && t("fieldInvoice")}
        >
          {(control) => (
            <Input
              required
              maxLength={32}
              autoComplete="off"
              {...control}
              {...register("invoiceNumber")}
            />
          )}
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={t("colAmount")}
            error={errors.amount && t("fieldAmount")}
          >
            {(control) => (
              <Input
                required
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                {...control}
                {...register("amount", { valueAsNumber: true })}
              />
            )}
          </FormField>
          <FormField label={t("currency")}>
            {(control) => (
              <Select className="w-full" {...control} {...register("currency")}>
                {currencies.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={t("colMethod")}>
            {(control) => (
              <Select className="w-full" {...control} {...register("method")}>
                {paymentMethods.map((method) => (
                  <option key={method} value={method}>
                    {t(methodKeys[method])}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={t("colDate")} error={errors.date && t("fieldDate")}>
            {(fieldProps) => (
              <Controller
                control={control}
                name="date"
                render={({ field: { value, onChange } }) => (
                  <DateSelect
                    id={fieldProps.id}
                    value={value}
                    onChange={onChange}
                    maxYear={new Date().getFullYear()}
                  />
                )}
              />
            )}
          </FormField>
        </div>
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
