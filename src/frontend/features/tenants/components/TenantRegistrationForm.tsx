"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { currencies } from "@/shared/constants/currencies";
import type { Rental } from "@/shared/schemas/room.schema";
import { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import {
  contractFeeKinds,
  maxFees,
  tenantRegistrationSchema,
  type TenantRegistrationForm as FormValues,
  type TenantRegistrationInput,
} from "@/shared/schemas/tenant-registration.schema";
import type { TenantPerson } from "@/shared/types/tenant-profile.types";
import type { RegistrationRoom } from "@/shared/types/tenant-registration.types";
import { standardDeposit } from "@/shared/utils/deposit";
import { withTenant } from "@/shared/utils/room";
import { formatDayMonthYear, localDate } from "@/shared/utils/date";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { useAuth } from "@/frontend/hooks/useAuth";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  PlusIcon,
  XMarkIcon,
} from "@/frontend/lib/icons";
import { registerTenant } from "../api/registration.api";
import { rentalsKey } from "../hooks/useTenants";
import { PersonFields, pair } from "./PersonFields";
import { PhotoField } from "./PhotoField";
import { RegistrationReview } from "./RegistrationReview";
import { RegistrationSection } from "./RegistrationSection";
import { photoUrl } from "./TenantPhoto";

const utilities = ["electricity", "water"] as const;
const footer =
  "flex flex-wrap justify-end gap-3 rounded-b-xl border-t border-base-300 bg-base-200/50 p-4 sm:px-8 sm:py-6";
const failures: Record<string, string> = {
  "HTTP 403": "regDenied",
  "HTTP 404": "regDenied",
  "HTTP 409": "regConflict",
};

const samplePerson = {
  name: "សុខ ដារ៉ា",
  phone: "012 345 678",
  email: "dara@example.com",
  gender: "male",
  birthDate: "1996-04-12",
  emergency: {
    name: "សុខ សុភា",
    relationship: "បងស្រី",
    phone: "098 765 432",
  },
} as const;

type Property = { id: string; name: string };

const startValues = (
  tenant: TenantPerson | null,
  properties: Property[],
): FormValues => ({
  requestKey: crypto.randomUUID(),
  tenantId: tenant?.tenantId ?? "",
  name: tenant?.name ?? "",
  nameKm: tenant?.nameKm ?? "",
  language: tenant?.language ?? "both",
  phone: tenant?.phone ?? "",
  email: tenant?.email ?? "",
  gender: tenant?.gender ?? "",
  birthDate: tenant?.birthDate ?? "",
  emergency: tenant?.emergency ?? { name: "", relationship: "", phone: "" },
  roomId: "",
  // Someone saved earlier stays in their property until they get a room.
  propertyId: tenant ? "" : (properties[0]?.id ?? ""),
  startDate: localDate(),
  endDate: "",
  rent: "",
  currency: "USD",
  electricity: { serial: "", value: "" },
  water: { serial: "", value: "" },
  fees: [],
  motorbikes: "",
  cars: "",
  deposit: "",
  advance: "",
  method: "cash",
  reference: "",
});

// Creates a tenant, or gives a room to one saved earlier. Without a room only
// the person is saved. With one it also records the contract, opening
// readings, recurring charges and money received. Staff who may not handle
// money see only the terms and readings, at the room's price.
export function TenantRegistrationForm({
  rooms,
  properties,
  tenant,
  base,
}: {
  rooms: RegistrationRoom[];
  properties: Property[];
  tenant: TenantPerson | null;
  base: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const client = useQueryClient();
  const { demo } = useAuth();
  const [defaultValues] = useState(() => startValues(tenant, properties));
  const [photo, setPhoto] = useState<File | null>(null);
  // The checked details, while they are being reviewed.
  const [review, setReview] = useState<TenantRegistrationInput | null>(null);
  // Changes when the form starts again, to close what the user opened.
  const [round, setRound] = useState(0);
  const savedPhoto = tenant?.hasPhoto ? photoUrl(tenant.tenantId) : null;
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors },
  } = useForm<FormValues, unknown, TenantRegistrationInput>({
    resolver: zodResolver(tenantRegistrationSchema),
    defaultValues,
  });
  const fees = useFieldArray({ control, name: "fees" });
  const values = useWatch({ control });
  const currency = values.currency ?? "USD";
  const room = rooms.find((row) => row.id === values.roomId);
  const money = !!room?.canRecordMoney;
  const roomDeposit = room?.currency === currency ? room.defaultDeposit : null;
  const deposit =
    roomDeposit ??
    standardDeposit(values.rent ?? "", room?.depositMonths ?? null, currency);

  const save = useMutation({
    mutationFn: async (input: TenantRegistrationInput) =>
      demo ? null : registerTenant(input, photo),
    onSuccess: (result, input) => {
      client.setQueryData<Rental[]>(rentalsKey, (rows) =>
        rows?.map((row) =>
          row.id === input.roomId
            ? withTenant(row, input.name, input.startDate)
            : row,
        ),
      );
      if (!input.roomId) router.replace(base);
      // The ledger shows the deposit and advance that were just posted.
      else if (result && money)
        router.replace(`${base}/${encodeURIComponent(result.tenantId)}/ledger`);
      else router.replace(`${base}/${encodeURIComponent(input.roomId)}`);
    },
  });

  // Another room starts from its own price and meters. No room clears them.
  function changeRoom(id: string) {
    const next = rooms.find((row) => row.id === id);
    // Each room starts in its own currency at its listed rate.
    setValue("currency", next?.currency ?? "USD");
    if (!next?.canRecordMoney) {
      setValue("fees", []);
      setValue("motorbikes", "");
      setValue("cars", "");
      setValue("deposit", "");
      setValue("advance", "");
      setValue("reference", "");
    }
    setValue("rent", next?.rent ?? "");
    for (const utility of utilities)
      setValue(utility, { serial: "", value: "" });
  }

  function check(input: TenantRegistrationInput) {
    // These rules depend on the chosen room's meters. The server repeats them.
    const focus = { shouldFocus: true };
    for (const utility of room ? utilities : []) {
      const { serial, value } = input[utility];
      const meter = room?.[utility];
      if (!value) continue;
      if (!meter && !serial)
        return setError(`${utility}.serial`, { type: "required" }, focus);
      if (meter?.value && Number(value) < Number(meter.value))
        return setError(`${utility}.value`, { type: "low" }, focus);
      if (meter?.date && meter.date > input.startDate)
        return setError("startDate", { type: "reading" }, focus);
    }
    save.reset();
    setReview(input);
  }

  function clear() {
    reset(startValues(tenant, properties));
    setPhoto(null);
    setRound(round + 1);
  }

  function fillSample() {
    for (const key of [
      "name",
      "phone",
      "email",
      "gender",
      "birthDate",
    ] as const)
      setValue(key, samplePerson[key], { shouldValidate: true });
    setValue("emergency", { ...samplePerson.emergency });
    setRound(round + 1);
  }

  const amountError = t(currency === "KHR" ? "fieldAmountKhr" : "fieldAmount");
  const header = (actions?: ReactNode) => (
    <>
      <PageHeader
        title={t(tenant ? "regAssignTitle" : "assign")}
        subtitle={t(tenant ? "regAssignSubtitle" : "regSubtitle")}
        actions={actions}
      />
      {demo && <Alert tone="info">{t("regDemo")}</Alert>}
    </>
  );
  if (review)
    return (
      <>
        {header()}
        <section className="panel">
          <RegistrationReview
            input={review}
            room={room}
            property={
              properties.length > 1
                ? properties.find(({ id }) => id === review.propertyId)?.name
                : undefined
            }
            photo={photo}
            savedPhoto={savedPhoto}
          />
          {save.error && (
            <div className="px-4 pb-4 sm:px-8">
              <Alert>{t(failures[save.error.message] ?? "regFailed")}</Alert>
            </div>
          )}
          <div className={footer}>
            <Button
              className="border-base-300 bg-base-100"
              disabled={save.isPending || save.isSuccess}
              onClick={() => setReview(null)}
            >
              <ArrowLeftIcon aria-hidden="true" className="size-4" />
              {t("regBack")}
            </Button>
            <Button
              className="btn-primary"
              disabled={save.isPending || save.isSuccess}
              onClick={() => save.mutate(review)}
            >
              {t(tenant ? "save" : "regSave")}
            </Button>
          </div>
        </section>
      </>
    );
  return (
    <>
      {header(
        !tenant && (
          <Button className="btn-ghost text-primary-text" onClick={fillSample}>
            {t("regSample")}
          </Button>
        ),
      )}
      <form noValidate className="panel" onSubmit={handleSubmit(check)}>
        <PhotoField
          key={"photo" + round}
          file={photo}
          saved={savedPhoto}
          onChange={setPhoto}
          onRemove={() => setPhoto(null)}
        />
        <PersonFields
          key={"person" + round}
          register={register}
          control={control}
          phoneRequired
          hasEmergency={!!values.emergency?.name}
        >
          <FormField
            label={t("regRoom")}
            hint={rooms.length ? undefined : t("noVacancy")}
            error={errors.roomId && t("fieldRoom")}
          >
            {(field) => (
              <Select
                className="w-full"
                {...field}
                {...register("roomId", {
                  onChange: (event) => changeRoom(event.target.value),
                })}
              >
                <option value="">{t("regRoomLater")}</option>
                {rooms.map((row) => (
                  <option key={row.id} value={row.id}>
                    {[row.unit, row.property, `${row.rent} ${row.currency}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          {!room && !tenant && properties.length > 1 && (
            <FormField label={t("regProperty")}>
              {(field) => (
                <Select
                  className="w-full"
                  {...field}
                  {...register("propertyId")}
                >
                  {properties.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          )}
        </PersonFields>

        {room && (
          <>
            <RegistrationSection step={1} title={t("regContract")}>
              <div className={pair}>
                <FormField
                  label={t("regStart")}
                  error={
                    errors.startDate &&
                    t(
                      errors.startDate.type === "reading"
                        ? "fieldStartReading"
                        : "fieldDate",
                    )
                  }
                >
                  {(field) => (
                    <Controller
                      control={control}
                      name="startDate"
                      render={({ field: { value, onChange } }) => (
                        <DateSelect
                          id={field.id}
                          value={value}
                          onChange={onChange}
                        />
                      )}
                    />
                  )}
                </FormField>
                <FormField
                  label={t("regEnd")}
                  hint={t("regEndHint")}
                  error={errors.endDate && t("fieldEndDate")}
                >
                  {(field) => (
                    <Controller
                      control={control}
                      name="endDate"
                      render={({ field: { value, onChange } }) => (
                        <DateSelect
                          id={field.id}
                          value={value}
                          onChange={onChange}
                          maxYear={new Date().getFullYear() + 15}
                        />
                      )}
                    />
                  )}
                </FormField>
                <FormField
                  label={t("regRent")}
                  hint={money ? undefined : t("regRentFixed")}
                  error={errors.rent && amountError}
                >
                  {(field) => (
                    <Input
                      required
                      readOnly={!money}
                      inputMode="decimal"
                      autoComplete="off"
                      className="tabular-nums"
                      {...field}
                      {...register("rent")}
                    />
                  )}
                </FormField>
                {money && (
                  <FormField label={t("currency")}>
                    {(field) => (
                      <Select
                        className="w-full"
                        {...field}
                        {...register("currency", {
                          // The listed rate is in one currency, so another is typed.
                          onChange: (event) =>
                            setValue(
                              "rent",
                              event.target.value === room.currency
                                ? room.rent
                                : "",
                            ),
                        })}
                      >
                        {currencies.map((code) => (
                          <option key={code}>{code}</option>
                        ))}
                      </Select>
                    )}
                  </FormField>
                )}
              </div>
            </RegistrationSection>

            <RegistrationSection
              step={2}
              title={t("regMeters")}
              description={t("regMetersHelp")}
            >
              {utilities.map((utility) => {
                const meter = room[utility];
                const name = t("ledgerType_" + utility);
                let hint: string | undefined;
                if (meter?.value && meter.date)
                  hint = t("regLastReading", {
                    serial: meter.serial,
                    value: meter.value,
                    date: formatDayMonthYear(meter.date),
                  });
                else if (meter)
                  hint = t("regMeterInUse", { serial: meter.serial });
                const invalid = errors[utility];
                return (
                  <div key={utility} className={pair}>
                    <FormField
                      label={t("regReading", { utility: name })}
                      hint={hint}
                      error={
                        invalid?.value &&
                        t(
                          invalid.value.type === "low"
                            ? "fieldReadingLow"
                            : "fieldReading",
                        )
                      }
                    >
                      {(field) => (
                        <Input
                          inputMode="decimal"
                          autoComplete="off"
                          className="tabular-nums"
                          {...field}
                          {...register(`${utility}.value`)}
                        />
                      )}
                    </FormField>
                    {!meter && (
                      <FormField
                        label={t("regSerial", { utility: name })}
                        hint={t("regSerialHint")}
                        error={invalid?.serial && t("fieldSerial")}
                      >
                        {(field) => (
                          <Input
                            maxLength={64}
                            autoComplete="off"
                            {...field}
                            {...register(`${utility}.serial`)}
                          />
                        )}
                      </FormField>
                    )}
                  </div>
                );
              })}
            </RegistrationSection>

            {money && (
              <RegistrationSection
                step={3}
                title={t("regCharges")}
                description={t("regChargesHelp")}
              >
                {fees.fields.map((fee, index) => {
                  const number = String(index + 1);
                  const invalid = errors.fees?.[index];
                  return (
                    <div
                      key={fee.id}
                      role="group"
                      aria-label={t("regFeeNumber", { number })}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_9rem_auto]"
                    >
                      <FormField
                        className="col-span-2 sm:col-span-1"
                        label={t("conFeeKind")}
                        error={invalid?.kind && t("conFeeTwice")}
                      >
                        {(field) => (
                          <Select
                            className="w-full"
                            {...field}
                            {...register(`fees.${index}.kind`)}
                          >
                            {contractFeeKinds.map((kind) => (
                              <option key={kind} value={kind}>
                                {t("conFeeKind_" + kind)}
                              </option>
                            ))}
                          </Select>
                        )}
                      </FormField>
                      <FormField
                        className="col-span-2 sm:col-span-1"
                        label={t("regFeeName")}
                        error={invalid?.description && t("fieldFeeName")}
                      >
                        {(field) => (
                          <Input
                            required={
                              (values.fees?.[index]?.kind ?? "other") ===
                              "other"
                            }
                            maxLength={80}
                            autoComplete="off"
                            placeholder={t("regFeeExample")}
                            {...field}
                            {...register(`fees.${index}.description`)}
                          />
                        )}
                      </FormField>
                      <FormField
                        label={`${t("colAmount")} (${currency})`}
                        error={invalid?.amount && amountError}
                      >
                        {(field) => (
                          <Input
                            required
                            inputMode="decimal"
                            autoComplete="off"
                            className="tabular-nums"
                            {...field}
                            {...register(`fees.${index}.amount`)}
                          />
                        )}
                      </FormField>
                      <Button
                        className="btn-ghost btn-square mt-7"
                        aria-label={t("regFeeRemove", { number })}
                        onClick={() => fees.remove(index)}
                      >
                        <XMarkIcon aria-hidden="true" className="size-5" />
                      </Button>
                    </div>
                  );
                })}
                <div className={pair + " order-last"}>
                  {(["motorbikes", "cars"] as const).map((name) => (
                    <FormField
                      key={name}
                      label={t(
                        name === "motorbikes" ? "conMotorbikes" : "conCars",
                      )}
                      hint={t("conVehiclesHint")}
                      error={errors[name] && t("fieldVehicles")}
                    >
                      {(field) => (
                        <Input
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={2}
                          className="tabular-nums"
                          {...field}
                          {...register(name)}
                        />
                      )}
                    </FormField>
                  ))}
                </div>
                {fees.fields.length < maxFees && (
                  <Button
                    className="justify-self-start border-base-300 bg-base-100"
                    onClick={() =>
                      fees.append({
                        kind: "other",
                        description: "",
                        amount: "",
                      })
                    }
                  >
                    <PlusIcon aria-hidden="true" className="size-4" />
                    {t("regFeeAdd")}
                  </Button>
                )}
              </RegistrationSection>
            )}

            {money && (
              <RegistrationSection
                step={4}
                title={t("regMoney")}
                description={t("regMoneyHelp")}
              >
                <div className={pair}>
                  {(["deposit", "advance"] as const).map((name) => (
                    <FormField
                      key={name}
                      label={`${t(name === "deposit" ? "regDeposit" : "regAdvance")} (${currency})`}
                      hint={
                        name === "deposit" && deposit
                          ? roomDeposit
                            ? t("roomDeposit") +
                              " · " +
                              roomDeposit +
                              " " +
                              currency
                            : t("regDepositStandard", {
                                months: room.depositMonths ?? "",
                                amount: `${deposit} ${currency}`,
                              })
                          : t(
                              name === "deposit"
                                ? "regDepositHint"
                                : "regAdvanceHint",
                            )
                      }
                      error={errors[name] && amountError}
                    >
                      {(field) => (
                        <Input
                          inputMode="decimal"
                          autoComplete="off"
                          className="tabular-nums"
                          {...field}
                          {...register(name)}
                        />
                      )}
                    </FormField>
                  ))}
                  {(values.deposit || values.advance) && (
                    <>
                      <FormField label={t("regAdvanceMethod")}>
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
                      <FormField label={t("regAdvanceReference")}>
                        {(field) => (
                          <Input
                            maxLength={64}
                            autoComplete="off"
                            {...field}
                            {...register("reference")}
                          />
                        )}
                      </FormField>
                    </>
                  )}
                </div>
              </RegistrationSection>
            )}
          </>
        )}

        <div className={footer}>
          <Button className="border-base-300 bg-base-100" onClick={clear}>
            {t("regClear")}
          </Button>
          <Button type="submit" className="btn-primary">
            {t("regReview")}
            <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </form>
    </>
  );
}
