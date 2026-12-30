"use client";
import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import type {
  ContractActionResult,
  ContractDetail,
} from "@/shared/types/contract.types";
import type { PaymentMethod } from "./form";
import { formatDay } from "@/shared/utils/date";
import { formatLedgerMoney, ledgerMonth } from "@/shared/utils/ledger-text";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { PlusIcon, XMarkIcon } from "@/frontend/lib/icons";
import {
  contractErrorKey,
  contractsApi,
} from "@/frontend/features/contracts/api/contracts.api";
import { parseTyped } from "@/frontend/features/deposits/components/deposit-amount";
import { billRows } from "./bill-rows";
import { readingProblem, useSettled } from "./form";
import {
  FormFooter,
  MethodField,
  ReadingField,
  Summary,
  type SummaryRow,
} from "./FormParts";

type Charge = { key: number; description: string; amount: string };

// One form for Move out on Room Assignments and Checkout on the contract page.
// The server works out every amount and saves only what was shown.
export function MoveOutForm({
  contract,
  today,
  onCancel,
  onSaved,
}: {
  contract: ContractDetail;
  today: string;
  onCancel: () => void;
  onSaved: (result: ContractActionResult) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { id, currency, meters } = contract;
  const [requestKey] = useState(() => crypto.randomUUID());
  const [moveOutDate, setMoveOutDate] = useState(today);
  const [readings, setReadings] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [charges, setCharges] = useState<Charge[]>([]);
  const [roomAfter, setRoomAfter] = useState<"available" | "maintenance">(
    "available",
  );
  const [method, setMethod] = useState<PaymentMethod>("cash");

  const last = (meter: ContractDetail["meters"][number]) =>
    meter.value !== null && meter.date
      ? { value: meter.value, date: meter.date }
      : null;
  // A reading already taken that day is used when the field is empty.
  const required = (meter: ContractDetail["meters"][number]) =>
    meter.date !== moveOutDate;
  const dateWrong =
    !moveOutDate || moveOutDate > today || moveOutDate < contract.startDate;
  const chargeWrong = (row: Charge) =>
    !row.description.trim() || parseTyped(row.amount, currency) === null;
  const valid =
    !dateWrong &&
    !charges.some(chargeWrong) &&
    !meters.some((meter) =>
      readingProblem(
        readings[meter.id] ?? "",
        last(meter),
        moveOutDate,
        required(meter),
      ),
    );
  const held = contract.deposit?.heldMinor ?? "0";
  const input = {
    moveOutDate,
    readings: meters.flatMap(({ id: meterId }) => {
      const value = readings[meterId]?.trim();
      return value ? [{ meterId, value }] : [];
    }),
    charges: charges.map(({ description, amount }) => ({
      description: description.trim(),
      amount: amount.trim(),
    })),
    settlement:
      held === "0"
        ? null
        : {
            mode: "apply" as const,
            applied: "0",
            refunded: "0",
            forfeited: "0",
            method,
            reference: "",
            date: today,
            reason: "",
          },
  };
  const settled = useSettled({ input, valid });
  const preview = useQuery({
    queryKey: ["checkout-preview", id, settled.value.input],
    queryFn: () => contractsApi.previewCheckout(id, settled.value.input),
    enabled: valid && settled.value.valid,
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const result = valid ? preview.data : undefined;
  const busy = settled.waiting || preview.isFetching;
  const save = useMutation({
    mutationFn: () =>
      contractsApi.checkout(id, {
        ...input,
        notes: notes.trim(),
        roomAfter,
        expected: result!.totals,
        requestKey,
      }),
    onSuccess: onSaved,
    // Shows the amounts as they are now.
    onError: () => void preview.refetch(),
  });
  const ready = !!result && !busy && !preview.error && !result.issues.length;

  const money = (minor: string | bigint) => formatLedgerMoney(minor, currency);
  const less = (minor: string | bigint) =>
    BigInt(minor) > 0n ? "− " + money(minor) : money(minor);
  let rows: SummaryRow[] = [];
  let total: SummaryRow | undefined;
  if (result) {
    const { totals } = result;
    const earlier = BigInt(result.owedMinor) - BigInt(totals.invoiceMinor);
    const debt = BigInt(totals.debtMinor);
    rows = [
      [t("conDeposit"), money(result.heldMinor)],
      [t("asnUnpaid"), less(earlier)],
      ...billRows(result.lines, currency, t),
      ...(totals.advanceMinor === "0"
        ? []
        : [[t("conAdvanceUsed"), money(totals.advanceMinor)] as SummaryRow]),
    ];
    total =
      debt > 0n
        ? [t("asnTenantPays"), money(debt)]
        : [t("asnRefund"), money(totals.refundedMinor)];
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !save.isPending) save.mutate();
      }}
    >
      <FormField
        label={t("conMoveOut")}
        error={dateWrong && t("asnDateFuture")}
      >
        {(field) => (
          <DateSelect
            id={field.id}
            value={moveOutDate}
            onChange={setMoveOutDate}
            minYear={Math.max(1990, Number(contract.startDate.slice(0, 4)) - 1)}
            maxYear={Number(today.slice(0, 4))}
          />
        )}
      </FormField>
      {meters.map((meter) => (
        <ReadingField
          key={meter.id}
          label={t("asnFinal_" + meter.utility)}
          value={readings[meter.id] ?? ""}
          onChange={(value) => setReadings({ ...readings, [meter.id]: value })}
          last={last(meter)}
          date={moveOutDate}
          required={required(meter)}
        />
      ))}
      {!meters.length && (
        <p className="text-sm text-secondary-text khmer-safe">
          {t("conNoMeters")}
        </p>
      )}
      <FormField label={t("asnNotes")}>
        {(field) => (
          <textarea
            className="textarea w-full"
            rows={2}
            maxLength={500}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            {...field}
          />
        )}
      </FormField>
      {charges.map((charge, index) => {
        const update = (change: Partial<Charge>) =>
          setCharges(
            charges.map((row) =>
              row.key === charge.key ? { ...row, ...change } : row,
            ),
          );
        return (
          <div
            key={charge.key}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-lg border border-base-300 p-3"
          >
            <FormField className="col-span-2" label={t("conDamageName")}>
              {(field) => (
                <Input
                  required
                  maxLength={80}
                  autoComplete="off"
                  value={charge.description}
                  onChange={(event) =>
                    update({ description: event.target.value })
                  }
                  {...field}
                />
              )}
            </FormField>
            <FormField
              label={`${t("depColAmount")} (${currency})`}
              error={
                !!charge.amount &&
                parseTyped(charge.amount, currency) === null &&
                t("conInvalidNumber")
              }
            >
              {(field) => (
                <Input
                  required
                  inputMode="decimal"
                  autoComplete="off"
                  className="tabular-nums"
                  value={charge.amount}
                  onChange={(event) => update({ amount: event.target.value })}
                  {...field}
                />
              )}
            </FormField>
            <button
              type="button"
              className="btn btn-ghost btn-square mt-7"
              aria-label={t("conDamageRemove", { number: String(index + 1) })}
              onClick={() =>
                setCharges(charges.filter((row) => row.key !== charge.key))
              }
            >
              <XMarkIcon aria-hidden="true" className="size-5" />
            </button>
          </div>
        );
      })}
      <div>
        <Button
          className="btn-sm h-9"
          disabled={charges.length >= 20}
          onClick={() =>
            setCharges([
              ...charges,
              {
                key: (charges.at(-1)?.key ?? 0) + 1,
                description: "",
                amount: "",
              },
            ])
          }
        >
          <PlusIcon aria-hidden="true" className="size-4" />
          {t("conDamageAdd")}
        </Button>
      </div>
      <FormField label={t("asnRoomAfter")}>
        {(field) => (
          <Select
            className="w-full"
            value={roomAfter}
            onChange={(event) =>
              setRoomAfter(
                event.target.value === "maintenance"
                  ? "maintenance"
                  : "available",
              )
            }
            {...field}
          >
            <option value="available">{t("asnStatus_available")}</option>
            <option value="maintenance">{t("asnStatus_maintenance")}</option>
          </Select>
        )}
      </FormField>
      {held !== "0" && (
        <MethodField
          label={t("conRefundMethod")}
          value={method}
          onChange={setMethod}
        />
      )}
      {result ? (
        <Summary rows={rows} total={total} busy={busy} />
      ) : (
        <p className="text-sm text-secondary-text khmer-safe">
          {t(valid && !preview.error ? "asnWorking" : "asnFillIn")}
        </p>
      )}
      {result?.issues.map((issue) => (
        <Alert key={issue}>{t("conIssue_" + issue)}</Alert>
      ))}
      {!!result?.unbilledMonths.length && (
        <Alert tone="info">
          {t("conUnbilled", {
            months: result.unbilledMonths
              .map((month) => ledgerMonth(month, t))
              .join(", "),
          })}
        </Alert>
      )}
      {result && result.creditMinor !== "0" && (
        <Alert tone="info">
          {t("asnCredit", { amount: money(result.creditMinor) })}
        </Alert>
      )}
      {result?.cancelsRenewal && (
        <Alert tone="info">
          {t("conCancelsRenewal", { reference: result.cancelsRenewal })}
        </Alert>
      )}
      {contract.endDate && moveOutDate < contract.endDate && (
        <p className="text-sm text-secondary-text khmer-safe">
          {t("asnEarly", { date: formatDay(contract.endDate, locale) })}
        </p>
      )}
      {valid && preview.error && !save.error && (
        <Alert>{t(contractErrorKey(preview.error))}</Alert>
      )}
      {save.error && <Alert>{t(contractErrorKey(save.error))}</Alert>}
      <FormFooter
        error={null}
        disabled={!ready}
        pending={save.isPending}
        onCancel={onCancel}
      />
    </form>
  );
}
