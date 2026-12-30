"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  invoicePaymentMethods,
  invoicePaymentSchema,
} from "@/shared/schemas/invoice-payment.schema";
import type { InvoiceDetail } from "@/shared/types/invoice.types";
import type { Currency } from "@/shared/types/currency.types";
import { localDate } from "@/shared/utils/date";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { otherMinor } from "@/shared/utils/localized";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";

type Part = {
  amount: string;
  method: (typeof invoicePaymentMethods)[number];
  reference: string;
};
const currencies = ["USD", "KHR"] as const;
const clean = (value: string) =>
  fromKhmerNumber(value.trim()).replaceAll(",", "");

// Minor units of a typed amount, or null when it is not a valid amount.
function minorOf(value: string, currency: Currency) {
  if (!value) return 0n;
  if (
    !(currency === "KHR" ? /^\d{1,12}$/ : /^\d{1,12}(\.\d{1,2})?$/).test(value)
  )
    return null;
  const [whole, fraction = ""] = value.split(".");
  return currency === "KHR"
    ? BigInt(whole)
    : BigInt(whole + fraction.padEnd(2, "0"));
}

// Dollars, riel or both. Riel is counted at the rate saved on the invoice.
export function InvoicePaymentModal({
  invoice,
  onClose,
  onSaved,
}: {
  invoice: InvoiceDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations();
  const [requestKey] = useState(() => crypto.randomUUID());
  const [date, setDate] = useState(localDate());
  const [parts, setParts] = useState<Record<Currency, Part>>({
    USD: { amount: "", method: "cash", reference: "" },
    KHR: { amount: "", method: "cash", reference: "" },
  });
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState(false);
  const { currency, exchangeRate } = invoice;
  // Without a saved rate only the invoice currency can be taken.
  const accepted = currencies.filter(
    (code) => code === currency || exchangeRate,
  );

  const typed = accepted.map((code) => {
    const minor = minorOf(clean(parts[code].amount), code);
    const value =
      minor === null
        ? null
        : code === currency
          ? minor
          : BigInt(otherMinor(minor.toString(), code, exchangeRate) ?? "0");
    return { code, minor, value };
  });
  const counted = typed.reduce((sum, row) => sum + (row.value ?? 0n), 0n);
  const left = BigInt(invoice.dueMinor) - counted;
  const bad = typed.some((row) => row.minor === null);
  const due = otherMinor(invoice.dueMinor, currency, exchangeRate);
  const update = (code: Currency, change: Partial<Part>) => {
    setParts((current) => ({
      ...current,
      [code]: { ...current[code], ...change },
    }));
    setFailed(false);
  };

  async function save() {
    setTried(true);
    if (bad || counted <= 0n || left < 0n) return;
    const input = invoicePaymentSchema.safeParse({
      parts: typed
        .filter((row) => row.minor)
        .map(({ code }) => ({
          currency: code,
          ...parts[code],
          amount: clean(parts[code].amount),
        })),
      date,
      notes: "",
      requestKey,
    });
    if (!input.success) return setFailed(true);
    setBusy(true);
    const response = await fetch(
      `/api/v1/invoices/${encodeURIComponent(invoice.id)}/payments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      },
    ).catch(() => null);
    setBusy(false);
    if (response?.ok) onSaved();
    else setFailed(true);
  }

  return (
    <Modal title={t("invcPay")} onClose={onClose}>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <p className="rounded-lg bg-base-200 p-3 khmer-safe">
          {t("invcDue")}: <b>{formatLedgerMoney(invoice.dueMinor, currency)}</b>
          {due !== null &&
            ` · ${formatLedgerMoney(due, currency === "USD" ? "KHR" : "USD")}`}
          <span className="block text-sm text-secondary-text">
            {t("invcPayHint")}
          </span>
        </p>
        {typed.map(({ code, minor }) => (
          <fieldset
            key={code}
            className="grid gap-3 border-t border-base-300 pt-4 sm:grid-cols-3"
          >
            <FormField
              label={t(code === "USD" ? "invcPayUsd" : "invcPayKhr")}
              error={
                minor === null &&
                t(
                  code === "KHR" && parts.KHR.amount.includes(".")
                    ? "invcPayWholeRiel"
                    : "invcPayBad",
                )
              }
            >
              {(control) => (
                <Input
                  {...control}
                  className="w-full tabular-nums"
                  inputMode={code === "KHR" ? "numeric" : "decimal"}
                  autoComplete="off"
                  placeholder={code === "USD" ? "0.00" : "0"}
                  value={parts[code].amount}
                  onChange={(event) =>
                    update(code, { amount: event.target.value })
                  }
                />
              )}
            </FormField>
            <FormField label={t("invcPayMethod")}>
              {(control) => (
                <Select
                  {...control}
                  className="w-full"
                  value={parts[code].method}
                  onChange={(event) =>
                    update(code, {
                      method: event.target.value as Part["method"],
                    })
                  }
                >
                  <option value="cash">{t("methodCash")}</option>
                  <option value="bank">{t("methodBank")}</option>
                  <option value="khqr">{t("methodKhqr")}</option>
                </Select>
              )}
            </FormField>
            {parts[code].method !== "cash" && (
              <FormField label={t("invcPayReference")}>
                {(control) => (
                  <Input
                    {...control}
                    className="w-full"
                    maxLength={64}
                    autoComplete="off"
                    value={parts[code].reference}
                    onChange={(event) =>
                      update(code, { reference: event.target.value })
                    }
                  />
                )}
              </FormField>
            )}
          </fieldset>
        ))}
        <FormField label={t("invcPayDate")}>
          {(control) => (
            <DateSelect
              id={control.id}
              value={date}
              onChange={setDate}
              maxYear={Number(localDate().slice(0, 4))}
            />
          )}
        </FormField>
        <dl
          className="grid grid-cols-[1fr_auto] gap-1 tabular-nums"
          aria-live="polite"
        >
          <dt className="khmer-safe">{t("invcPayCounted")}</dt>
          <dd className="text-right font-semibold">
            {formatLedgerMoney(counted, currency)}
          </dd>
          <dt className="khmer-safe">{t("invcPayRemaining")}</dt>
          <dd className="text-right font-semibold">
            {formatLedgerMoney(left < 0n ? 0n : left, currency)}
          </dd>
        </dl>
        {left < 0n && <Alert>{t("invcPayTooMuch")}</Alert>}
        {tried && !bad && counted <= 0n && <Alert>{t("invcPayEmpty")}</Alert>}
        {failed && <Alert>{t("invcPayFailed")}</Alert>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("invcCancel")}</Button>
          <Button type="submit" className="btn-payment" disabled={busy}>
            {t("invcPay")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
