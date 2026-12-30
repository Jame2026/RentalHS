"use client";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import type {
  DepositActionResult,
  DepositContract,
} from "@/shared/types/deposit.types";
import { localDate } from "@/shared/utils/date";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { depositErrorKey, depositKeys, depositsApi } from "../api/deposits.api";
import { parseTyped } from "./deposit-amount";
import { DepositLoading } from "./DepositFacts";

type Props = {
  onClose: () => void;
  onSaved: (result: DepositActionResult) => void;
};

export function RecordDepositModal(props: Props) {
  const t = useTranslations();
  const contracts = useQuery({
    queryKey: depositKeys.contracts,
    queryFn: depositsApi.contracts,
  });
  return (
    <Modal title={t("depRecord")} onClose={props.onClose} className="max-w-xl">
      {!contracts.data ? (
        <DepositLoading
          failed={contracts.isError}
          onRetry={() => void contracts.refetch()}
          onClose={props.onClose}
        />
      ) : contracts.data.length ? (
        <RecordForm contracts={contracts.data} {...props} />
      ) : (
        <>
          <Alert tone="info">{t("depNoContracts")}</Alert>
          <div className="flex justify-end">
            <Button onClick={props.onClose}>{t("ledgerClose")}</Button>
          </div>
        </>
      )}
    </Modal>
  );
}

type Form = {
  contractId: string;
  amount: string;
  date: string;
  method: (typeof ledgerPaymentMethods)[number];
  reference: string;
  notes: string;
};

function RecordForm({
  contracts,
  onClose,
  onSaved,
}: Props & { contracts: DepositContract[] }) {
  const t = useTranslations();
  const [requestKey] = useState(() => crypto.randomUUID());
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<Form>({
    defaultValues: {
      contractId: "",
      amount: "",
      date: localDate(),
      method: "cash",
      reference: "",
      notes: "",
    },
  });
  const contractId = useWatch({ control, name: "contractId" });
  const currency =
    contracts.find((row) => row.id === contractId)?.currency ?? "USD";
  const save = useMutation({
    mutationFn: (form: Form) =>
      depositsApi.record({
        ...form,
        amount: form.amount.trim(),
        reference: form.reference.trim(),
        notes: form.notes.trim(),
        requestKey,
      }),
    onSuccess: onSaved,
  });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={handleSubmit((form) => save.mutate(form))}
    >
      <FormField
        label={t("depContract")}
        error={errors.contractId && t("depContractRequired")}
      >
        {(field) => (
          <Select
            required
            className="w-full"
            {...field}
            {...register("contractId", { required: true })}
          >
            <option value="">{t("depContractChoose")}</option>
            {contracts.map((row) => (
              <option key={row.id} value={row.id}>
                {[
                  row.tenant,
                  `${row.property} — ${row.room}`,
                  row.reference,
                ].join(" · ")}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label={`${t("depColAmount")} (${currency})`}
          error={
            errors.amount &&
            t(currency === "KHR" ? "fieldAmountKhr" : "fieldAmount")
          }
        >
          {(field) => (
            <Input
              required
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums"
              {...field}
              {...register("amount", {
                validate: (value) => parseTyped(value, currency) !== null,
              })}
            />
          )}
        </FormField>
        <FormField
          label={t("depReceivedOn")}
          error={errors.date && t("fieldDate")}
        >
          {(field) => (
            <Controller
              control={control}
              name="date"
              rules={{
                validate: (value) => !!value && value <= localDate(),
              }}
              render={({ field: { value, onChange } }) => (
                <DateSelect
                  id={field.id}
                  value={value}
                  onChange={onChange}
                  maxYear={Number(localDate().slice(0, 4))}
                />
              )}
            />
          )}
        </FormField>
        <FormField label={t("depMethod")}>
          {(field) => (
            <Select
              className="w-full capitalize"
              {...field}
              {...register("method")}
            >
              {ledgerPaymentMethods.map((method) => (
                <option key={method} value={method}>
                  {t("ledgerMethod_" + method)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField label={t("depReferenceOptional")}>
          {(field) => (
            <Input
              maxLength={64}
              autoComplete="off"
              {...field}
              {...register("reference")}
            />
          )}
        </FormField>
      </div>
      <FormField label={t("depNotesOptional")}>
        {(field) => (
          <textarea
            className="textarea w-full"
            rows={2}
            maxLength={500}
            {...field}
            {...register("notes")}
          />
        )}
      </FormField>
      <p className="text-sm text-secondary-text khmer-safe">
        {t("depNotIncome")}
      </p>
      {save.error && <Alert>{t(depositErrorKey(save.error))}</Alert>}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t("cancel")}</Button>
        <Button type="submit" className="btn-primary" disabled={save.isPending}>
          {t("depSave")}
        </Button>
      </div>
    </form>
  );
}
