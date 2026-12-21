"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  useMutation,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import type {
  CheckoutLine,
  CheckoutPreview,
  ContractDetail,
} from "@/shared/types/contract.types";
import { localDate } from "@/shared/utils/date";
import {
  formatLedgerDate,
  formatLedgerMoney,
  ledgerMonth,
} from "@/shared/utils/ledger-text";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Skeleton } from "@/frontend/components/ui/Skeleton";
import { parseTyped } from "@/frontend/features/deposits/components/deposit-amount";
import { ArrowLeftIcon, PlusIcon, XMarkIcon } from "@/frontend/lib/icons";
import { contractErrorKey, contractsApi } from "./api/contracts.api";
import { Facts, type Fact } from "./components/ContractCard";
import {
  emptySettlement,
  readSettlement,
  settlementInput,
} from "./components/settlement";
import { SettlementFields } from "./components/SettlementFields";
import { readingFits } from "./components/reading";

const steps = [
  "conStepDate",
  "conStepMeters",
  "conStepDamage",
  "conStepInvoice",
  "conStepDeposit",
  "conStepReview",
];
type Charge = { key: number; description: string; amount: string };

// Nothing is saved until the last step. The server works out every amount in
// steps 4 to 6, and saves only if they are still the same when confirmed.
export function CheckoutPage({ contract }: { contract: ContractDetail }) {
  const t = useTranslations();
  const { id, currency, meters } = contract;
  const base = `/${useLocale()}/contracts/${encodeURIComponent(id)}`;
  const today = localDate();
  // A stay cannot end before its start or before a reading already taken.
  const earliest = meters.reduce(
    (latest, meter) =>
      meter.date && meter.date > latest ? meter.date : latest,
    contract.startDate,
  );
  const [requestKey] = useState(() => crypto.randomUUID());
  const [step, setStep] = useState(1);
  const [tried, setTried] = useState(false);
  const [moveOutDate, setMoveOutDate] = useState(today);
  const [readings, setReadings] = useState<Record<string, string>>({});
  const [charges, setCharges] = useState<Charge[]>([]);
  const [settlement, setSettlement] = useState(emptySettlement);

  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current !== step) heading.current?.focus();
    shown.current = step;
  }, [step]);

  const money = (minor: string | bigint) => formatLedgerMoney(minor, currency);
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
  };
  // The bill before the deposit is touched.
  const bill = usePreview(id, { ...input, settlement: null }, step === 4);
  const held = BigInt(bill.data?.heldMinor ?? "0");
  const owed = BigInt(bill.data?.totals.debtMinor ?? "0");
  const receivedOn = contract.deposit?.receivedOn ?? contract.startDate;
  const { split, problem } = readSettlement(
    settlement,
    held,
    owed,
    currency,
    receivedOn,
  );
  const chosen = held > 0n ? settlementInput(settlement) : null;
  const review = usePreview(id, { ...input, settlement: chosen }, step === 6);
  const confirm = useMutation({
    mutationFn: (expected: CheckoutPreview["totals"]) =>
      contractsApi.checkout(id, {
        ...input,
        settlement: chosen,
        expected,
        requestKey,
      }),
    // Shows the amounts as they are now.
    onError: () => void review.refetch(),
  });

  const dateWrong = moveOutDate < earliest || moveOutDate > today;
  const readingWrong = (meter: ContractDetail["meters"][number]) =>
    !readingFits(
      readings[meter.id] ?? "",
      meter.value,
      meter.date === moveOutDate,
    );
  const chargeWrong = (charge: Charge) =>
    !charge.description.trim() || parseTyped(charge.amount, currency) === null;
  const blocked = [
    dateWrong,
    meters.some(readingWrong),
    charges.some(chargeWrong),
    !bill.data || bill.isFetching || bill.data.issues.length > 0,
    held > 0n && !!problem,
    !review.data || review.isFetching || review.data.issues.length > 0,
  ][step - 1];

  function next() {
    setTried(true);
    if (blocked) return;
    if (step === 6) {
      confirm.mutate(review.data!.totals);
      return;
    }
    setTried(false);
    setStep(step + 1);
  }
  function back() {
    setTried(false);
    confirm.reset();
    setStep(step - 1);
  }

  if (confirm.data)
    return (
      <div className="grid gap-5">
        <Alert tone="success">
          {t(confirm.data.sample ? "conDemoSaved" : "conSaved")}
        </Alert>
        <div>
          <Link className="btn btn-primary" href={base}>
            {t("conTitle", { reference: contract.reference })}
          </Link>
        </div>
      </div>
    );

  return (
    <div className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-5">
      <div>
        <Link
          className="link inline-flex min-h-9 items-center gap-1 text-sm text-secondary-text no-underline hover:underline khmer-safe"
          href={base}
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {t("conBack")}
        </Link>
        <h1 className="break-words text-2xl font-semibold khmer-safe">
          {t("conCheckoutTitle", { reference: contract.reference })}
        </h1>
        <p className="mt-1 text-sm text-secondary-text khmer-safe">
          {contract.tenant} · {contract.property} — {contract.room}
        </p>
      </div>
      {contract.sample && <Alert tone="info">{t("conSample")}</Alert>}
      <form
        noValidate
        className="panel grid gap-5 p-4 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          next();
        }}
      >
        <div>
          <p className="text-sm text-secondary-text khmer-safe">
            {t("conStep", { step: String(step), total: String(steps.length) })}
          </p>
          <progress
            aria-hidden="true"
            className="progress progress-primary my-2 w-full"
            value={step}
            max={steps.length}
          />
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-lg font-semibold outline-none khmer-safe"
          >
            {t(steps[step - 1])}
          </h2>
        </div>

        {step === 1 && (
          <FormField
            label={t("conMoveOut")}
            hint={t("conMoveOutHint", { date: formatLedgerDate(earliest) })}
            error={tried && dateWrong && t("conDateInvalid")}
          >
            {(field) => (
              <Input
                required
                type="date"
                min={earliest}
                max={today}
                value={moveOutDate}
                onChange={(event) => setMoveOutDate(event.target.value)}
                {...field}
              />
            )}
          </FormField>
        )}

        {step === 2 &&
          (meters.length ? (
            meters.map((meter) => (
              <FormField
                key={meter.id}
                label={t("conReading", {
                  utility: t("ledgerType_" + meter.utility),
                  serial: meter.serial,
                })}
                hint={
                  meter.value && meter.date
                    ? t("conReadingLast", {
                        value: meter.value,
                        date: formatLedgerDate(meter.date),
                      })
                    : undefined
                }
                error={tried && readingWrong(meter) && t("conReadingLow")}
              >
                {(field) => (
                  <Input
                    inputMode="decimal"
                    autoComplete="off"
                    className="tabular-nums"
                    value={readings[meter.id] ?? ""}
                    onChange={(event) =>
                      setReadings({
                        ...readings,
                        [meter.id]: event.target.value,
                      })
                    }
                    {...field}
                  />
                )}
              </FormField>
            ))
          ) : (
            <p className="text-secondary-text khmer-safe">{t("conNoMeters")}</p>
          ))}

        {step === 3 && (
          <>
            <p className="text-sm text-secondary-text khmer-safe">
              {t("conDamageHelp")}
            </p>
            {charges.map((charge, index) => {
              const update = (change: Partial<Charge>) =>
                setCharges(
                  charges.map((row) =>
                    row === charge ? { ...row, ...change } : row,
                  ),
                );
              return (
                <div
                  key={charge.key}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto]"
                >
                  <FormField
                    className="col-span-2 sm:col-span-1"
                    label={t("conDamageName")}
                    error={tried && chargeWrong(charge) && t("conDamageError")}
                  >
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
                  <FormField label={`${t("depColAmount")} (${currency})`}>
                    {(field) => (
                      <Input
                        required
                        inputMode="decimal"
                        autoComplete="off"
                        className="tabular-nums"
                        value={charge.amount}
                        onChange={(event) =>
                          update({ amount: event.target.value })
                        }
                        {...field}
                      />
                    )}
                  </FormField>
                  <button
                    type="button"
                    className="btn btn-ghost btn-square mt-7"
                    aria-label={t("conDamageRemove", {
                      number: String(index + 1),
                    })}
                    onClick={() =>
                      setCharges(charges.filter((row) => row !== charge))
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
          </>
        )}

        {step === 4 && (
          <Loaded query={bill}>
            {(preview) => <FinalInvoice preview={preview} />}
          </Loaded>
        )}

        {step === 5 && bill.data && (
          <>
            <Facts
              rows={[
                [t("conOwed"), money(bill.data.owedMinor)],
                [t("conAdvanceUsed"), money(bill.data.totals.advanceMinor)],
                [t("conHeld"), money(held)],
              ]}
            />
            {held > 0n ? (
              <>
                <SettlementFields
                  form={settlement}
                  onChange={setSettlement}
                  split={split}
                  problem={tried ? problem : null}
                  held={held}
                  owed={owed}
                  currency={currency}
                  receivedOn={receivedOn}
                />
                {problem !== "split" && problem !== "owed" && (
                  <Facts
                    rows={[
                      [t("conApplied"), money(split.applied)],
                      [t("conRefunded"), money(split.refunded)],
                      [t("conForfeited"), money(split.forfeited)],
                      [t("conDebtLeft"), money(owed - split.applied)],
                    ]}
                  />
                )}
              </>
            ) : (
              <p className="text-secondary-text khmer-safe">
                {t("conNothingHeld")}
              </p>
            )}
          </>
        )}

        {step === 6 && (
          <Loaded query={review}>
            {(preview) => (
              <>
                <Facts
                  rows={[
                    [t("conMoveOut"), formatLedgerDate(moveOutDate)],
                    [t("conStepInvoice"), money(preview.totals.invoiceMinor)],
                    [t("conOwed"), money(preview.owedMinor)],
                    [t("conAdvanceUsed"), money(preview.totals.advanceMinor)],
                    [t("conApplied"), money(preview.totals.appliedMinor)],
                    [t("conRefunded"), money(preview.totals.refundedMinor)],
                    [t("conForfeited"), money(preview.totals.forfeitedMinor)],
                    [t("conDebtLeft"), money(preview.totals.debtMinor)],
                    ...(preview.creditMinor === "0"
                      ? []
                      : [
                          [
                            t("conAdvanceLeft"),
                            money(preview.creditMinor),
                          ] as Fact,
                        ]),
                  ]}
                />
                {preview.creditMinor !== "0" && (
                  <p className="text-sm text-secondary-text khmer-safe">
                    {t("conAdvanceKept")}
                  </p>
                )}
                {preview.cancelsRenewal && (
                  <Alert tone="info">
                    {t("conCancelsRenewal", {
                      reference: preview.cancelsRenewal,
                    })}
                  </Alert>
                )}
                <p className="khmer-safe">{t("conCheckoutAsk")}</p>
              </>
            )}
          </Loaded>
        )}

        {confirm.error && <Alert>{t(contractErrorKey(confirm.error))}</Alert>}
        <div className="flex flex-wrap justify-between gap-2">
          {step === 1 ? (
            <Link className="btn" href={base}>
              {t("cancel")}
            </Link>
          ) : (
            <Button disabled={confirm.isPending} onClick={back}>
              {t("conBack")}
            </Button>
          )}
          <Button
            type="submit"
            className={step === 6 ? "btn-warning" : "btn-primary"}
            disabled={
              confirm.isPending || ((step === 4 || step === 6) && blocked)
            }
          >
            {t(step === 6 ? "conCheckoutConfirm" : "conNext")}
          </Button>
        </div>
      </form>
    </div>
  );
}

type PreviewInput = Parameters<typeof contractsApi.previewCheckout>[1];

function usePreview(id: string, input: PreviewInput, enabled: boolean) {
  return useQuery({
    queryKey: ["checkout-preview", id, input],
    queryFn: () => contractsApi.previewCheckout(id, input),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

function Loaded({
  query,
  children,
}: {
  query: UseQueryResult<CheckoutPreview>;
  children: (preview: CheckoutPreview) => React.ReactNode;
}) {
  const t = useTranslations();
  if (query.isFetching) return <Skeleton className="h-48" />;
  if (query.error)
    return (
      <Alert>
        <span className="khmer-safe">{t(contractErrorKey(query.error))}</span>
        <Button className="btn-sm" onClick={() => void query.refetch()}>
          {t("depRetry")}
        </Button>
      </Alert>
    );
  if (!query.data) return null;
  return (
    <>
      {query.data.issues.map((issue) => (
        <Alert key={issue}>{t("conIssue_" + issue)}</Alert>
      ))}
      {children(query.data)}
    </>
  );
}

function FinalInvoice({ preview }: { preview: CheckoutPreview }) {
  const t = useTranslations();
  const money = (minor: string) => formatLedgerMoney(minor, preview.currency);
  const name = ({ kind, description }: CheckoutLine) => {
    if (kind === "rent") return t("conLine_rent");
    if (kind === "electricity" || kind === "water")
      return t("ledgerType_" + kind);
    return description;
  };
  return (
    <>
      {preview.billedMonth && (
        <Alert tone="info">
          {t("conBilledMonth", { number: preview.billedMonth })}
        </Alert>
      )}
      {preview.lines.length > 0 && preview.totals.invoiceMinor !== "0" ? (
        <Facts
          rows={[
            ...preview.lines.map((line): Fact => [
              name(line),
              money(line.amountMinor),
            ]),
            [t("conTotal"), money(preview.totals.invoiceMinor)],
          ]}
        />
      ) : (
        !preview.issues.length && (
          <p className="text-secondary-text khmer-safe">{t("conNoFinal")}</p>
        )
      )}
      {preview.unbilledMonths.length > 0 && (
        <Alert tone="info">
          {t("conUnbilled", {
            months: preview.unbilledMonths
              .map((month) => ledgerMonth(month, t))
              .join(", "),
          })}
        </Alert>
      )}
    </>
  );
}
