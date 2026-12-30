"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { editOccupantSchema } from "@/shared/schemas/contract.schema";
import type {
  ContractActionResult,
  ContractDetail,
  ContractOccupant,
} from "@/shared/types/contract.types";
import { localDate } from "@/shared/utils/date";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { contractsApi } from "../api/contracts.api";
import { FormEnd } from "./ContractFormParts";

type Props = {
  contract: ContractDetail;
  onClose: () => void;
  onSaved: (result: ContractActionResult) => void;
};
type Form = {
  name: string;
  relationship: string;
  contact: string;
  email: string;
  birthDate: string;
  idNumber: string;
  stayFrom: string;
};
const filled = (value: string) => !!value.trim();

export function OccupantModal({
  contract,
  occupant,
  onClose,
  onSaved,
}: Props & { occupant?: ContractOccupant }) {
  const t = useTranslations();
  const [requestKey] = useState(() => crypto.randomUUID());
  // The tenant's name is kept in the tenant record, not here.
  const isTenant = !!occupant?.tenantId;
  const today = localDate();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Form>({
    defaultValues: {
      name: occupant?.name ?? "",
      relationship: occupant?.relationship ?? "",
      contact: occupant?.contact ?? "",
      email: occupant?.email ?? "",
      birthDate: occupant?.birthDate ?? "",
      idNumber: "",
      stayFrom:
        occupant?.stayFrom ??
        (today < contract.startDate ? contract.startDate : today),
    },
  });
  const save = useMutation({
    mutationFn: (form: Form) =>
      occupant
        ? contractsApi.editOccupant(contract.id, occupant.id, form)
        : contractsApi.addOccupant(contract.id, { ...form, requestKey }),
    onSuccess: onSaved,
  });
  return (
    <Modal
      title={t(occupant ? "conEditOccupant" : "conAddOccupant")}
      onClose={onClose}
      className="max-w-xl"
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={handleSubmit((form) => save.mutate(form))}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={t("conName")}
            hint={isTenant ? t("conTenantNameNote") : undefined}
            error={errors.name && t("conRequired")}
          >
            {(field) => (
              <Input
                required
                readOnly={isTenant}
                maxLength={80}
                autoComplete="off"
                {...field}
                {...register("name", { validate: filled })}
              />
            )}
          </FormField>
          {!isTenant && (
            <FormField
              label={t("conRelationship")}
              hint={t("conRelationshipHint")}
              error={errors.relationship && t("conRequired")}
            >
              {(field) => (
                <Input
                  required
                  maxLength={40}
                  autoComplete="off"
                  {...field}
                  {...register("relationship", { validate: filled })}
                />
              )}
            </FormField>
          )}
          <FormField label={t("conContact")}>
            {(field) => (
              <Input
                type="tel"
                maxLength={40}
                autoComplete="off"
                {...field}
                {...register("contact")}
              />
            )}
          </FormField>
          {isTenant && (
            <FormField
              label={t("conEmailField")}
              error={errors.email && t("conEmailInvalid")}
            >
              {(field) => (
                <Input
                  type="email"
                  maxLength={254}
                  autoComplete="off"
                  {...field}
                  {...register("email", {
                    validate: (value) =>
                      editOccupantSchema.shape.email.safeParse(value).success,
                  })}
                />
              )}
            </FormField>
          )}
          <FormField label={t("conBirthDate")}>
            {(field) => (
              <Controller
                control={control}
                name="birthDate"
                render={({ field: { value, onChange } }) => (
                  <DateSelect
                    id={field.id}
                    value={value}
                    onChange={onChange}
                    minYear={1900}
                    maxYear={Number(today.slice(0, 4))}
                    yearOrder="desc"
                  />
                )}
              />
            )}
          </FormField>
          <FormField
            label={t("conIdNumber")}
            hint={
              occupant?.idMasked
                ? t("conIdKeep", { id: occupant.idMasked })
                : undefined
            }
          >
            {(field) => (
              <Input
                maxLength={40}
                autoComplete="off"
                {...field}
                {...register("idNumber")}
              />
            )}
          </FormField>
          <FormField
            label={t("conStayFrom")}
            error={errors.stayFrom && t("conDateInvalid")}
          >
            {(field) => (
              <Controller
                control={control}
                name="stayFrom"
                rules={{
                  validate: (value) =>
                    !!value &&
                    value >= contract.startDate &&
                    (!occupant?.movedOutOn || value <= occupant.movedOutOn),
                }}
                render={({ field: { value, onChange } }) => (
                  <DateSelect
                    id={field.id}
                    value={value}
                    onChange={onChange}
                    minYear={Math.max(1990, Number(contract.startDate.slice(0, 4)) - 1)}
                    maxYear={Number(today.slice(0, 4)) + 5}
                    yearOrder="desc"
                  />
                )}
              />
            )}
          </FormField>
        </div>
        <FormEnd
          error={save.error}
          pending={save.isPending}
          submitLabel={t("save")}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}

export function MoveOutModal({
  contract,
  occupant,
  onClose,
  onSaved,
}: Props & { occupant: ContractOccupant }) {
  const t = useTranslations();
  const today = localDate();
  const [date, setDate] = useState(today);
  const [invalid, setInvalid] = useState(false);
  const save = useMutation({
    mutationFn: () => contractsApi.moveOut(contract.id, occupant.id, date),
    onSuccess: onSaved,
  });
  return (
    <Modal title={t("conMarkMovedOut")} onClose={onClose} className="max-w-md">
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const wrong = date < occupant.stayFrom || date > today;
          setInvalid(wrong);
          if (!wrong) save.mutate();
        }}
      >
        <p className="khmer-safe">
          {t("conMoveOutText", { name: occupant.name })}
        </p>
        <FormField
          label={t("conMoveOut")}
          error={invalid && t("conDateInvalid")}
        >
          {(field) => (
            <DateSelect
              id={field.id}
              value={date}
              onChange={setDate}
              minYear={Math.max(1990, Number(occupant.stayFrom.slice(0, 4)) - 1)}
              maxYear={Number(today.slice(0, 4))}
              yearOrder="desc"
            />
          )}
        </FormField>
        <FormEnd
          error={save.error}
          pending={save.isPending}
          submitLabel={t("conMarkMovedOut")}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}

export function CapacityModal({ contract, onClose, onSaved }: Props) {
  const t = useTranslations();
  const [value, setValue] = useState(String(contract.capacity ?? ""));
  const [invalid, setInvalid] = useState(false);
  const save = useMutation({
    mutationFn: (capacity: number | null) =>
      contractsApi.capacity(contract.id, capacity),
    onSuccess: onSaved,
  });
  return (
    <Modal title={t("conCapacityTitle")} onClose={onClose} className="max-w-md">
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const text = fromKhmerNumber(value.trim());
          const wrong = !/^([1-9]|[1-4]\d|50)?$/.test(text);
          setInvalid(wrong);
          if (!wrong) save.mutate(text ? Number(text) : null);
        }}
      >
        <FormField
          label={t("conCapacityField")}
          hint={t("conCapacityHint")}
          error={invalid && t("conInvalidNumber")}
        >
          {(field) => (
            <Input
              inputMode="numeric"
              autoComplete="off"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              {...field}
            />
          )}
        </FormField>
        <FormEnd
          error={save.error}
          pending={save.isPending}
          submitLabel={t("save")}
          onClose={onClose}
        />
      </form>
    </Modal>
  );
}
