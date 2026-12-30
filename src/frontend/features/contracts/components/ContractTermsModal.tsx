"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  termAmounts,
  type ContractActionResult,
  type ContractDetail,
  type ContractRate,
  type TermCurrencies,
} from "@/shared/types/contract.types";
import { addDays } from "@/shared/utils/contract";
import { localDate } from "@/shared/utils/date";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { formatLedgerDate } from "@/shared/utils/ledger-text";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import {
  parseTyped,
  toTyped,
} from "@/frontend/features/deposits/components/deposit-amount";
import { contractsApi } from "../api/contracts.api";
import { FormEnd } from "./ContractFormParts";
import { parseZero } from "./settlement";
import { termCurrency, validRate } from "./term-currency";

type Form = {
  startDate: string;
  endDate: string;
  rent: string;
  waterFee: string;
  internetFee: string;
  maintenanceFee: string;
  trashFee: string;
  motorbikes: string;
  cars: string;
  electricityRate: string;
  waterRate: string;
  dueDay: string;
};

const fees = [
  ["waterFee", "conWaterFee"],
  ["internetFee", "conInternetFee"],
  ["maintenanceFee", "conMaintenanceFee"],
  ["trashFee", "conTrashFee"],
] as const;
const rates = [
  ["electricityRate", "conElectricityRate", "kWh"],
  ["waterRate", "conWaterRate", "m³"],
] as const;
const vehicles = [
  ["motorbikes", "conMotorbikes"],
  ["cars", "conCars"],
] as const;

// Only the contract's own rate fills the field; the property's rate is a blank.
const ownRate = (rate: ContractRate | null) =>
  rate && !rate.isDefault ? rate.unitPrice : "";
const matches = (pattern: RegExp) => (value: string) =>
  pattern.test(fromKhmerNumber(value.trim()));

// Edits this contract's terms, or creates the contract that follows it.
export function ContractTermsModal({
  contract,
  renew = false,
  onClose,
  onSaved,
}: {
  contract: ContractDetail;
  renew?: boolean;
  onClose: () => void;
  onSaved: (result: ContractActionResult) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { currency } = contract;
  // The contract's own amounts. Null when the property's applies.
  const saved = {
    waterFee: contract.waterFeeMinor,
    internetFee: contract.internetFeeMinor,
    maintenanceFee: contract.maintenanceFeeMinor,
    trashFee: contract.trashFeeMinor,
    electricityRate: ownRate(contract.electricityRate),
    waterRate: ownRate(contract.waterRate),
  };
  const [currencies, setCurrencies] = useState(
    () =>
      Object.fromEntries(
        termAmounts.map((name) => [
          name,
          termCurrency(
            saved[name] === null
              ? null
              : {
                  value: saved[name],
                  currency: contract.currencies[name] ?? currency,
                },
            currency,
            locale,
          ),
        ]),
      ) as Required<TermCurrencies>,
  );
  const typedFee = (name: (typeof fees)[number][0]) =>
    saved[name] === null ? "" : toTyped(saved[name], currencies[name]);
  // In Khmer, emptying a dollar amount makes its field a riel one.
  const toRiel =
    (name: (typeof termAmounts)[number]) =>
    ({ target }: { target: { value: string } }) => {
      if (locale === "km" && !target.value.trim())
        setCurrencies((all) => ({ ...all, [name]: "KHR" }));
    };
  const [requestKey] = useState(() => crypto.randomUUID());
  // The first day a renewal can start on.
  const [earliest] = useState(() =>
    addDays(contract.endDate ?? localDate(), 1),
  );
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<Form>({
    defaultValues: {
      startDate: renew ? earliest : contract.startDate,
      endDate: renew ? addDays(earliest, 364) : (contract.endDate ?? ""),
      rent: toTyped(contract.rentMinor, currency),
      waterFee: typedFee("waterFee"),
      internetFee: typedFee("internetFee"),
      maintenanceFee: typedFee("maintenanceFee"),
      trashFee: typedFee("trashFee"),
      motorbikes: String(contract.motorbikes),
      cars: String(contract.cars),
      electricityRate: saved.electricityRate,
      waterRate: saved.waterRate,
      dueDay: contract.dueDay ? String(contract.dueDay) : "",
    },
  });
  const amounts = useWatch({ control, name: termAmounts });
  const converts = termAmounts.some(
    (name, index) =>
      currencies[name] !== currency && /[1-9១-៩]/.test(amounts[index]),
  );
  const save = useMutation({
    mutationFn: ({ startDate, ...form }: Form) => {
      const terms = {
        ...form,
        waterFee: form.waterFee.trim() || "0",
        currencies,
      };
      return renew
        ? contractsApi.renew(contract.id, { ...terms, startDate, requestKey })
        : contractsApi.update(contract.id, {
            ...terms,
            version: contract.version,
          });
    },
    onSuccess: onSaved,
  });
  return (
    <Modal
      title={t(renew ? "conRenew" : "conEdit")}
      onClose={onClose}
      className="max-w-2xl"
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={handleSubmit((form) => save.mutate(form))}
      >
        <p className="text-sm text-secondary-text khmer-safe">
          {t(renew ? "conRenewNote" : "conEditNote")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {renew && (
            <FormField
              label={t("conStart")}
              error={
                errors.startDate &&
                t("conStartError", {
                  date: formatLedgerDate(addDays(earliest, -1)),
                })
              }
            >
              {(field) => (
                <Controller
                  control={control}
                  name="startDate"
                  rules={{ validate: (value) => !!value && value >= earliest }}
                  render={({ field: { value, onChange } }) => (
                    <DateSelect
                      id={field.id}
                      value={value}
                      onChange={onChange}
                      minYear={Math.max(1990, Number(earliest.slice(0, 4)) - 1)}
                    />
                  )}
                />
              )}
            </FormField>
          )}
          <FormField
            label={t("conEnd")}
            error={errors.endDate && t("conEndError")}
          >
            {(field) => (
              <Controller
                control={control}
                name="endDate"
                rules={{
                  validate: (value, form) => !value || value >= form.startDate,
                }}
                render={({ field: { value, onChange } }) => (
                  <DateSelect
                    id={field.id}
                    value={value}
                    onChange={onChange}
                    minYear={Math.max(1990, Number(earliest.slice(0, 4)) - 1)}
                    maxYear={new Date().getFullYear() + 15}
                  />
                )}
              />
            )}
          </FormField>
          <FormField
            label={`${t("conRent")} (${currency})`}
            error={errors.rent && t("conInvalidNumber")}
          >
            {(field) => (
              <Input
                required
                inputMode="decimal"
                autoComplete="off"
                className="tabular-nums"
                {...field}
                {...register("rent", {
                  validate: (value) => parseTyped(value, currency) !== null,
                })}
              />
            )}
          </FormField>
          {fees.map(([name, label]) => (
            <FormField
              key={name}
              label={`${t(label)} (${currencies[name]})`}
              hint={t(name === "waterFee" ? "conWaterHint" : "conFeeHint")}
              error={errors[name] && t("conInvalidNumber")}
            >
              {(field) => (
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  className="tabular-nums"
                  {...field}
                  {...register(name, {
                    onChange: toRiel(name),
                    validate: (value) =>
                      !value.trim() ||
                      parseZero(value, currencies[name]) !== null,
                  })}
                />
              )}
            </FormField>
          ))}
          {rates.map(([name, label, unit]) => (
            <FormField
              key={name}
              label={`${t(label)} (${currencies[name]}/${unit})`}
              hint={t("conRateHint")}
              error={errors[name] && t("conInvalidNumber")}
            >
              {(field) => (
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  className="tabular-nums"
                  {...field}
                  {...register(name, {
                    onChange: toRiel(name),
                    validate: (value) => validRate(value, currencies[name]),
                  })}
                />
              )}
            </FormField>
          ))}
          {vehicles.map(([name, label]) => (
            <FormField
              key={name}
              label={t(label)}
              hint={t("conVehiclesHint")}
              error={errors[name] && t("fieldVehicles")}
            >
              {(field) => (
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  className="tabular-nums"
                  {...field}
                  {...register(name, { validate: matches(/^(1?\d|20)?$/) })}
                />
              )}
            </FormField>
          ))}
          <FormField
            label={t("conDueDay")}
            hint={
              contract.defaultDueDay
                ? t("conDueDayDefault", { day: String(contract.defaultDueDay) })
                : t("conDueDayHint", { days: String(contract.defaultDueDays) })
            }
            error={errors.dueDay && t("conInvalidNumber")}
          >
            {(field) => (
              <Input
                inputMode="numeric"
                autoComplete="off"
                {...field}
                {...register("dueDay", {
                  validate: matches(/^([1-9]|1\d|2[0-8])?$/),
                })}
              />
            )}
          </FormField>
        </div>
        {converts && (
          <p className="text-sm text-secondary-text khmer-safe">
            {t("conConvertNote")}
          </p>
        )}
        <FormEnd
          error={save.error}
          conflict="conErrorOverlap"
          pending={save.isPending}
          submitLabel={t(renew ? "conCreateRenewal" : "save")}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}
