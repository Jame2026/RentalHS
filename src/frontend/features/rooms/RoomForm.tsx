"use client";
import { useEffect, useState } from "react";
import { localDate } from "@/shared/utils/date";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { standardDeposit } from "@/shared/utils/deposit";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { currencies } from "@/shared/constants/currencies";
import {
  roomSchema,
  furnishings,
  type Rental,
  type RoomInput,
} from "@/shared/schemas/room.schema";
import type { RoomFormOptions } from "@/shared/types/property.types";

import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { CheckCircleIcon } from "@/frontend/lib/icons";
import { Select } from "@/frontend/components/ui/Select";
import { useAuth } from "@/frontend/hooks/useAuth";
import { apiClient } from "@/frontend/lib/api-client";
import { propertyErrorKey } from "../properties/api/properties.api";

const pair = "grid gap-4 sm:grid-cols-2";

// In demo mode the room exists only in this browser.
function demoRoom(input: RoomInput, options: RoomFormOptions): Rental {
  const { unit, rent, currency, propertyId, capacity, floor, coverImageUrl } =
    input;
  const [whole, fraction = ""] = rent.split(".");
  return {
    id: "demo-" + crypto.randomUUID(),
    unit,
    tenant: "",
    rentMinor: whole + fraction.padEnd(currency === "USD" ? 2 : 0, "0"),
    currency,
    status: input.status ?? "available",
    movesIn: null,
    property: options.properties.find((p) => p.id === propertyId)?.name,
    type: options.types.find((t) => t.id === input.roomTypeId)?.name,
    capacity: Number(capacity),
    floor: Number(floor),
    coverImageUrl,
  };
}
const requiredKeys = [
  "propertyId",
  "unit",
  "floor",
  "roomTypeId",
  "capacity",
  "rent",
  "currency",
  "defaultDeposit",
  "status",
] as const;

function blankRoom({ properties, types }: RoomFormOptions): RoomInput {
  return {
    propertyId: properties[0]?.id ?? "",
    unit: "",
    floor: String(properties[0]?.floors[0] ?? ""),
    roomTypeId: types[0]?.id ?? "",
    capacity: "2",
    defaultDeposit: "",
    status: "available",
    bedCount: "1",
    bathroomCount: "1",
    furnishingStatus: "UNFURNISHED",
    rent: "",
    currency: properties[0]?.currency ?? "USD",
    electricityMeter: "",
    waterMeter: "",
    notes: "",
    tenant: "",
  };
}

export function RoomForm({
  options,
  propertyLocked = false,
  initial,
  hidden = [],
  layout = "modal",
  toolbar,
  onClose,
  onSaved,
}: {
  options: RoomFormOptions;
  // The form was opened on a property, so the room goes there.
  propertyLocked?: boolean;
  initial?: { values: RoomInput; manual: boolean };
  /** Optional fields a room form template leaves out. */
  hidden?: readonly string[];
  /** "page" shows the form inline with a header, as in Settings. */
  layout?: "modal" | "page";
  /** Extra header controls for the page layout, such as a form picker. */
  toolbar?: React.ReactNode;
  onClose: () => void;
  onSaved: (room: Rental) => void;
}) {
  const t = useTranslations();
  const { demo } = useAuth();
  const { properties, types } = options;
  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<RoomInput>({
    resolver: zodResolver(roomSchema),
    defaultValues: initial?.values ?? blankRoom(options),
  });
  const page = layout === "page";
  const filled = useWatch({ control, name: requiredKeys }).filter(
    (v) => String(v ?? "").trim() !== "",
  ).length;
  const [propertyId, currency, rent] = useWatch({
    control,
    name: ["propertyId", "currency", "rent"],
  });
  const property = properties.find((row) => row.id === propertyId);
  const [manual, setManual] = useState(initial?.manual ?? false);
  const suggested =
    standardDeposit(
      fromKhmerNumber(rent),
      property?.depositMonths ?? null,
      currency,
    ) ?? "0";
  useEffect(() => {
    if (!manual) setValue("defaultDeposit", suggested);
  }, [manual, suggested, setValue]);
  const fieldInput = (
    name: keyof RoomInput,
    label: string,
    placeholder?: string,
  ) => {
    if (hidden.includes(name)) return null;
    const meter = name === "waterMeter" || name === "electricityMeter";
    const photo = name === "coverImageUrl";
    const date = name === "lastMeterReadingDate";
    return (
      <FormField
        label={label}
        error={
          errors[name] &&
          t(
            photo
              ? "roomBadUrl"
              : meter
                ? errors[name]?.message === "Meters need different numbers"
                  ? "fieldMeterSame"
                  : "roomBadMeter"
                : "roomBad",
          )
        }
      >
        {(field) => (
          <Input
            {...field}
            {...register(name)}
            type={date ? "date" : "text"}
            max={date ? localDate() : undefined}
            maxLength={meter ? 50 : photo ? 500 : 14}
            inputMode={photo ? "url" : meter || date ? "text" : "decimal"}
            placeholder={placeholder}
          />
        )}
      </FormField>
    );
  };
  // A section whose fields the template all hides is left out.
  const section = (
    title: string,
    keys: readonly string[],
    children: React.ReactNode,
  ) =>
    keys.every((k) => hidden.includes(k)) ? null : page ? (
      card(title, children)
    ) : (
      <details className="rounded-xl border border-base-300 px-4">
        <summary className="cursor-pointer py-3 font-semibold khmer-safe">
          {title}
        </summary>
        <div className={pair + " pb-4"}>{children}</div>
      </details>
    );
  const card = (
    title: string,
    children: React.ReactNode,
    badge?: React.ReactNode,
  ) => (
    <section className="panel min-w-0 overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-base-300 px-4 py-3">
        <h2 className="font-semibold text-primary-text khmer-safe">{title}</h2>
        {badge}
      </header>
      <div className={pair + " p-4"}>{children}</div>
    </section>
  );
  const save = useMutation({
    mutationFn: async (input: RoomInput) =>
      demo
        ? demoRoom(input, options)
        : ((await (await apiClient("/api/v1/rooms", input)).json()) as Rental),
    onSuccess: (room) => onSaved(room),
  });
  const close = () => {
    if (!save.isPending) onClose();
  };
  const propertyField = (
    <FormField label={t("regProperty")}>
      {(field) =>
        propertyLocked ? (
          <Input disabled value={property?.name ?? ""} {...field} />
        ) : (
          <Select
            className="w-full"
            {...field}
            {...register("propertyId", {
              onChange: (event) => {
                const next = properties.find(
                  (row) => row.id === event.target.value,
                );
                setValue("floor", String(next?.floors[0] ?? ""));
                setManual(false);
                if (next) setValue("currency", next.currency);
              },
            })}
          >
            {properties.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        )
      }
    </FormField>
  );
  const coreFields = (
    <>
      <FormField label={t("roomNumber")} error={errors.unit && t("fieldUnit")}>
        {(field) => (
          <Input
            required
            maxLength={32}
            autoComplete="off"
            {...field}
            {...register("unit")}
          />
        )}
      </FormField>
      <FormField label={t("roomFloor")} error={errors.floor && t("fieldFloor")}>
        {(field) => (
          <Select className="w-full" {...field} {...register("floor")}>
            {property?.floors.map((number) => (
              <option key={number} value={number}>
                {number === 0 ? t("roomGround") : number}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FormField
        label={t("roomType")}
        error={errors.roomTypeId && t("fieldRoomType")}
      >
        {(field) => (
          <Select className="w-full" {...field} {...register("roomTypeId")}>
            {types.map(({ id }, index) => (
              <option key={id} value={id}>
                {t("roomKind" + index)}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FormField
        label={t("roomCapacity")}
        error={errors.capacity && t("roomBad")}
      >
        {(field) => (
          <Input
            required
            inputMode="numeric"
            maxLength={5}
            autoComplete="off"
            {...field}
            {...register("capacity")}
          />
        )}
      </FormField>
      <FormField
        label={t("roomRate")}
        error={errors.rent && t("roomBadAmount")}
      >
        {(field) => (
          <Input
            required
            inputMode="decimal"
            autoComplete="off"
            className="tabular-nums"
            {...field}
            {...register("rent")}
          />
        )}
      </FormField>
      <FormField label={t("currency")}>
        {(field) => (
          <Select className="w-full" {...field} {...register("currency")}>
            {currencies.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </Select>
        )}
      </FormField>
      <FormField
        label={t("roomDeposit") + " (" + currency + ")"}
        error={errors.defaultDeposit && t("roomBadAmount")}
      >
        {(field) => (
          <Input
            required
            inputMode="decimal"
            {...field}
            {...register("defaultDeposit", {
              onChange: () => setManual(true),
            })}
          />
        )}
      </FormField>
      <FormField label={t("status")}>
        {(field) => (
          <Select className="w-full" {...field} {...register("status")}>
            <option value="available">{t("available")}</option>
            <option value="maintenance">{t("maintenance")}</option>
          </Select>
        )}
      </FormField>
    </>
  );
  const extraSections = (
    <>
      {section(
        t("roomPhysical"),
        [
          "areaSqm",
          "furnishingStatus",
          "bedCount",
          "bathroomCount",
          "hasBalcony",
          "hasKitchen",
          "notes",
        ],
        <>
          {fieldInput("areaSqm", t("roomArea"))}
          {!hidden.includes("furnishingStatus") && (
            <FormField label={t("roomFurnishing")}>
              {(field) => (
                <Select
                  className="w-full"
                  {...field}
                  {...register("furnishingStatus")}
                >
                  {furnishings.map((f) => (
                    <option key={f} value={f}>
                      {t("room_" + f)}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          )}
          {fieldInput("bedCount", t("roomBeds"))}
          {fieldInput("bathroomCount", t("roomBaths"))}
          {(["hasBalcony", "hasKitchen"] as const)
            .filter((k) => !hidden.includes(k))
            .map((k) => (
              <label key={k} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="checkbox checkbox-sm"
                  {...register(k)}
                />
                {t(k === "hasKitchen" ? "roomKitchen" : "roomBalcony")}
              </label>
            ))}
          {!hidden.includes("notes") && (
            <FormField className="sm:col-span-2" label={t("roomNotes")}>
              {(field) => (
                <textarea
                  className="textarea w-full"
                  rows={3}
                  maxLength={500}
                  {...field}
                  {...register("notes")}
                />
              )}
            </FormField>
          )}
        </>,
      )}
      {section(
        t("roomMeters"),
        [
          "electricityMeter",
          "lastElectricReading",
          "waterMeter",
          "lastWaterReading",
          "lastMeterReadingDate",
        ],
        <>
          {fieldInput("electricityMeter", t("roomElectricityMeter"))}
          {fieldInput("lastElectricReading", t("roomElectric"), "0")}
          {fieldInput("waterMeter", t("roomWaterMeter"))}
          {fieldInput("lastWaterReading", t("roomWater"), "0")}
          {fieldInput("lastMeterReadingDate", t("roomReadOn"))}
        </>,
      )}
      {section(
        t("roomOverrides") + " (" + currency + ")",
        [
          "electricityRateOverride",
          "waterRateOverride",
          "trashFeeOverride",
          "wifiFeeOverride",
        ],
        <>
          <p className="text-sm text-secondary-text sm:col-span-2">
            {t("roomInherit")}
          </p>
          {fieldInput(
            "electricityRateOverride",
            t("roomPowerRate"),
            property?.electricityRateOverride,
          )}
          {fieldInput(
            "waterRateOverride",
            t("roomWaterRate"),
            property?.waterRateOverride,
          )}
          {fieldInput(
            "trashFeeOverride",
            t("roomTrash"),
            property?.trashFeeOverride,
          )}
          {fieldInput(
            "wifiFeeOverride",
            t("roomWifi"),
            property?.wifiFeeOverride,
          )}
        </>,
      )}
      {section(
        t("roomMedia"),
        ["coverImageUrl", "galleryImages"],
        <>
          {fieldInput("coverImageUrl", t("roomCover"))}
          {!hidden.includes("galleryImages") && (
            <FormField
              label={t("roomGallery")}
              error={errors.galleryImages && t("roomBadUrl")}
            >
              {(field) => (
                <textarea
                  className="textarea w-full"
                  rows={3}
                  {...field}
                  {...register("galleryImages")}
                />
              )}
            </FormField>
          )}
        </>,
      )}
    </>
  );
  const problems = (
    <>
      {!!Object.keys(errors).length && <Alert>{t("roomCheck")}</Alert>}
      {save.error && (
        <Alert>{t(propertyErrorKey(save.error, "roomConflict"))}</Alert>
      )}
    </>
  );
  if (page)
    return (
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        noValidate
        onSubmit={handleSubmit(
          (input) => save.mutate(input),
          (_, event) => {
            for (const el of (
              event?.target as HTMLFormElement
            ).querySelectorAll("details"))
              el.open = true;
          },
        )}
      >
        <header className="panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold khmer-safe">
              {t("roomFormTitle")}
            </h1>
            {toolbar}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <output
              aria-live="polite"
              className="btn pointer-events-none cursor-default gap-2 border-base-300 bg-base-100 font-normal text-secondary-text shadow-none"
            >
              <CheckCircleIcon
                aria-hidden="true"
                className={
                  "size-5 " +
                  (filled === requiredKeys.length
                    ? "text-success-text"
                    : "text-muted")
                }
              />
              <span className="font-semibold tabular-nums text-base-content">
                {filled} / {requiredKeys.length}
              </span>{" "}
              {t("propCompleted")}
            </output>
            <Button
              disabled={save.isPending}
              onClick={() => {
                reset(blankRoom(options));
                setManual(false);
                save.reset();
              }}
            >
              {t("propReset")}
            </Button>
            <Button
              type="submit"
              className="btn-primary"
              disabled={save.isPending}
            >
              {t("save")}
            </Button>
          </div>
        </header>
        {problems}
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
          {card(
            t("roomRequiredInfo"),
            <>
              {propertyField}
              {coreFields}
            </>,
            <span className="rounded-full border border-base-300 px-3 py-0.5 text-sm tabular-nums">
              {filled} / {requiredKeys.length}
            </span>,
          )}
          {extraSections}
        </div>
      </form>
    );
  return (
    <Modal title={t("add")} onClose={close} className="max-w-2xl">
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        noValidate
        onSubmit={handleSubmit(
          (input) => save.mutate(input),
          (_, event) => {
            for (const el of (
              event?.target as HTMLFormElement
            ).querySelectorAll("details"))
              el.open = true;
          },
        )}
      >
        {propertyField}
        <div className={pair}>{coreFields}</div>
        {extraSections}
        {problems}
        <div className="flex justify-end gap-3">
          <Button disabled={save.isPending} onClick={close}>
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            className="btn-primary"
            disabled={save.isPending || save.isSuccess}
          >
            {t("save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
