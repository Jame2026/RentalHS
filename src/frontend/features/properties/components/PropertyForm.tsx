import { useState, type ComponentProps, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { get, useForm, useWatch, type Path } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { currencies } from "@/shared/constants/currencies";
import {
  amenities,
  lateFeeTypes,
  propertySchema,
  propertyStatuses,
  propertyTypes,
  waterBases,
  type PropertyInput,
} from "@/shared/schemas/property.schema";
import type {
  PropertyActionResult,
  PropertyDetail,
  PropertyProfile,
} from "@/shared/types/property.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { ChevronDownIcon } from "@/frontend/lib/icons";
import { propertiesApi, propertyErrorKey } from "../api/properties.api";
import { MapPicker, reverseGeocode } from "./MapPicker";
import { geocodedAddress } from "./geocodedAddress";
import { OwnerLocationButton } from "./OwnerLocationButton";
import { CambodiaAddressInput } from "../../contracts/components/CambodiaAddressInput";
import { genders } from "@/shared/schemas/tenant-registration.schema";
import { cambodiaProvinces } from "@/shared/constants/cambodia-address";

const grid = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";
// Sent to the browser, so restrict it to this site in Google Cloud.
const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const required = "after:text-error-text after:content-['_*']";

type Name = Path<PropertyInput>;
type Panel = "place" | "contacts" | "terms" | "rules";

const empty: PropertyProfile = {
  name: "",
  code: "",
  type: "room_rental",
  status: "active",
  floors: "1",
  description: "",
  address: "",
  commune: "",
  district: "",
  province: "",
  nameKm: "",
  postalCode: "",
  country: "Cambodia",
  latitude: "",
  longitude: "",
  mapsUrl: "",
  ownerName: "",
  ownerPhone: "",
  ownerEmail: "",
  ownerTelegram: "",
  ownerSex: "",
  ownerYear: "",
  ownerNationalId: "",
  ownerAddress: "",
  managerName: "",
  managerPhone: "",
  managerEmail: "",
  emergencyContact: "",
  amenities: [],
  curfew: "",
  petsAllowed: false,
  smokingAllowed: false,
  houseRules: "",
  billing: {
    currency: "USD",
    electricityRate: "",
    waterBasis: "metered",
    waterRate: "",
    trashFee: "",
    wifiFee: "",
    motorbikeFee: "",
    carFee: "",
    commonFee: "",
    dueDay: "",
    graceDays: "",
    lateFeeType: "none",
    lateFeeValue: "",
    depositMonths: "1",
    bankName: "",
    accountName: "",
    accountNumber: "",
    paymentNote: "",
  },
};

// The message for each field that can be wrong.
const messages: Partial<Record<Name, string>> = {
  name: "fieldPropertyName",
  code: "fieldPropertyCode",
  address: "fieldRequired",
  district: "fieldRequired",
  province: "fieldRequired",
  country: "fieldRequired",
  latitude: "fieldLatitude",
  longitude: "fieldLongitude",
  mapsUrl: "fieldUrl",
  ownerName: "fieldRequired",
  ownerPhone: "fieldPhone",
  ownerEmail: "fieldEmail",
  ownerTelegram: "fieldTelegram",
  managerPhone: "fieldPhone",
  managerEmail: "fieldEmail",
  emergencyContact: "fieldPhone",
  "billing.electricityRate": "fieldRate",
  "billing.waterRate": "fieldRate",
  "billing.dueDay": "fieldDueDay",
  "billing.graceDays": "fieldGraceDays",
  "billing.lateFeeValue": "fieldLateFee",
  "billing.depositMonths": "fieldDepositMonths",
};
const feeNames = [
  "trashFee",
  "wifiFee",
  "motorbikeFee",
  "carFee",
  "commonFee",
] as const;
// A panel with a mistake opens by itself.
const panelFields: Record<Panel, Name[]> = {
  place: [
    "code",
    "description",
    "commune",
    "postalCode",
    "latitude",
    "longitude",
    "mapsUrl",
  ],
  contacts: ["managerName", "managerPhone", "managerEmail", "emergencyContact"],
  terms: [
    ...feeNames.map((name) => `billing.${name}` as const),
    "billing.graceDays",
    "billing.lateFeeValue",
    "billing.depositMonths",
    "billing.bankName",
    "billing.accountName",
    "billing.accountNumber",
    "billing.paymentNote",
  ],
  rules: ["amenities", "curfew", "houseRules"],
};

function Section({
  title,
  note,
  open,
  onToggle,
  children,
}: {
  title: string;
  note?: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details
      className="group rounded-lg border border-base-300"
      open={open}
      onToggle={(event) => onToggle(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block font-semibold khmer-safe">{title}</span>
          {note && (
            <span className="block text-sm text-secondary-text khmer-safe">
              {note}
            </span>
          )}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-secondary-text transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="grid gap-4 border-t border-base-300 p-4">{children}</div>
    </details>
  );
}

// Adds a property, or edits the one given. The required part is always open;
// the rest is in panels. Users who may not configure billing do not see it.
export function PropertyForm({
  property,
  initial,
  onClose,
  onSaved,
}: {
  property?: PropertyDetail;
  initial?: PropertyInput;
  onClose: () => void;
  onSaved: (result: PropertyActionResult) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const lang = locale === "km" ? "km" : "en";
  const canBill = !property || property.can.billing;
  const [location, setLocation] = useState<{
    status: "idle" | "locating" | "located" | "denied" | "failed";
    meters?: number;
    address?: "filled" | "missing";
  }>({ status: "idle" });
  const [mapOpen, setMapOpen] = useState(false);
  const [opened, setOpened] = useState<Partial<Record<Panel, boolean>>>({});
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<PropertyInput>({
    resolver: zodResolver(propertySchema),
    defaultValues: property
      ? {
          ...property.profile,
          billing: canBill ? property.profile.billing : null,
        }
      : (initial ?? empty),
  });
  const billing = useWatch({ control, name: "billing" });
  const ownerAddress = useWatch({ control, name: "ownerAddress" }) ?? "";
  const currentProvince = useWatch({ control, name: "province" }) ?? "";
  const currentDistrict = useWatch({ control, name: "district" }) ?? "";
  const currentCommune = useWatch({ control, name: "commune" }) ?? "";
  const matchedProvince = cambodiaProvinces.find(
    (p) => p.km === currentProvince || p.en === currentProvince,
  );
  const districtOptions = matchedProvince?.districts ?? [];
  const matchedDistrict = districtOptions.find(
    (d) => d.km === currentDistrict || d.en === currentDistrict,
  );
  const communeOptions = matchedDistrict?.villages ?? [];
  const provinceChoices: [string, string][] = [
    ["", t("addrSelectProvince")],
    ...(currentProvince && !matchedProvince
      ? [[currentProvince, currentProvince] as [string, string]]
      : []),
    ...cambodiaProvinces.map((p) => {
      const label = lang === "km" ? p.km : p.en;
      return [label, label] as [string, string];
    }),
  ];
  const districtChoices: [string, string][] = [
    ["", t("addrSelectDistrict")],
    ...(currentDistrict && !matchedDistrict
      ? [[currentDistrict, currentDistrict] as [string, string]]
      : []),
    ...districtOptions.map((d) => {
      const label = lang === "km" ? d.km : d.en;
      return [label, label] as [string, string];
    }),
  ];
  const matchedCommune = communeOptions.find(
    (v) => v.km === currentCommune || v.en === currentCommune,
  );
  const communeChoices: [string, string][] = [
    ["", t("addrSelectVillage")],
    ...(currentCommune && !matchedCommune
      ? [[currentCommune, currentCommune] as [string, string]]
      : []),
    ...communeOptions.map((v) => {
      const label = lang === "km" ? v.km : v.en;
      return [label, label] as [string, string];
    }),
  ];
  const save = useMutation({
    mutationFn: (input: PropertyInput) =>
      property
        ? propertiesApi.update(property.id, {
            ...input,
            version: property.version,
          })
        : propertiesApi.create(input),
    onSuccess: (result) => onSaved(result),
  });
  const close = () => {
    if (!save.isPending) onClose();
  };
  const lowest = property?.highestFloorUsed ?? 0;
  const invalid = (name: Name) =>
    get(errors, name) as { type: string } | undefined;
  function submit(input: PropertyInput) {
    const focus = { shouldFocus: true };
    if (property && !input.code) {
      setOpened({ ...opened, place: true });
      return setError("code", { type: "required" }, focus);
    }
    if (Number(input.floors) < lowest)
      return setError("floors", { type: "used" }, focus);
    save.mutate(input);
  }
  const panel = (key: Panel) => ({
    open: !!opened[key] || panelFields[key].some((name) => !!invalid(name)),
    onToggle: (open: boolean) =>
      setOpened((now) => (!!now[key] === open ? now : { ...now, [key]: open })),
  });

  const currentLatitude = useWatch({ control, name: "latitude" }) ?? "";
  const currentLongitude = useWatch({ control, name: "longitude" }) ?? "";

  function setPoint(lat: number, lng: number) {
    const latitude = lat.toFixed(6);
    const longitude = lng.toFixed(6);
    const options = { shouldDirty: true, shouldValidate: true };
    setValue("latitude", latitude, options);
    setValue("longitude", longitude, options);
    setValue(
      "mapsUrl",
      `https://www.google.com/maps?q=${latitude},${longitude}`,
      options,
    );
  }

  // Fills the address boxes from the map. Nothing is saved until Save.
  async function fillAddress(key: string, lat: number, lng: number) {
    try {
      const found = geocodedAddress(
        await reverseGeocode(key, lang, { lat, lng }),
        lang,
      );
      if (!found.province) return "missing" as const;
      const options = { shouldDirty: true, shouldValidate: true };
      const moved =
        found.province !== (matchedProvince?.[lang] ?? currentProvince);
      setValue("province", found.province, options);
      // An old district or commune must not stay under a new province.
      if (found.district || moved)
        setValue("district", found.district, options);
      if (found.commune || moved) setValue("commune", found.commune, options);
      if (found.street) setValue("address", found.street, options);
      return "filled" as const;
    } catch {
      return "missing" as const;
    }
  }

  function useCurrentLocation() {
    // The browser only offers this on https or localhost.
    if (!navigator.geolocation) return setLocation({ status: "failed" });
    setLocation({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        setPoint(coords.latitude, coords.longitude);
        const address = mapsKey
          ? await fillAddress(mapsKey, coords.latitude, coords.longitude)
          : undefined;
        setLocation({
          status: "located",
          meters: Math.round(coords.accuracy),
          address,
        });
      },
      (error) =>
        setLocation({
          status: error.code === error.PERMISSION_DENIED ? "denied" : "failed",
        }),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  // Shown under the street address and again beside the map fields.
  const locationPicker = (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className="btn btn-sm btn-outline"
        disabled={location.status === "locating"}
        onClick={useCurrentLocation}
      >
        {t("propUseLocation")}
      </button>
      <p aria-live="polite" className="text-sm text-secondary-text khmer-safe">
        {location.status === "idle" && t("propLocationHint")}
        {location.status === "locating" && t("propLocating")}
        {location.status === "located" &&
          t("propLocated", { meters: location.meters ?? 0 })}{" "}
        {location.address === "filled" && t("propAddressFilled")}
        {location.address === "missing" && t("propAddressNotFound")}
        {location.status === "denied" && t("propLocationDenied")}
        {location.status === "failed" && t("propLocationFailed")}
      </p>
    </div>
  );

  const currency = billing?.currency ?? "USD";
  const mustFill = (label: string) => (
    <span className={required}>{t(label)}</span>
  );
  // One labelled text box.
  const text = (
    name: Name,
    label: ReactNode,
    {
      hint,
      error,
      ...props
    }: ComponentProps<"input"> & { hint?: string; error?: string } = {},
  ) => (
    <FormField
      key={name}
      label={label}
      hint={hint}
      error={invalid(name) && (error ?? t(messages[name] ?? "fieldInvalid"))}
    >
      {(field) => (
        <Input autoComplete="off" {...props} {...field} {...register(name)} />
      )}
    </FormField>
  );
  const number = { inputMode: "decimal", className: "tabular-nums" } as const;
  const choice = (
    name: Name,
    label: ReactNode,
    options: readonly (readonly [string, string])[],
    hint?: string,
  ) => (
    <FormField label={label} hint={hint}>
      {(field) => (
        <Select className="w-full" {...field} {...register(name)}>
          {options.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
  const area = (
    name: Name,
    label: string,
    maxLength: number,
    hint?: string,
  ) => (
    <FormField label={t(label)} hint={hint}>
      {(field) => (
        <textarea
          className="textarea w-full"
          rows={3}
          maxLength={maxLength}
          {...field}
          {...register(name)}
        />
      )}
    </FormField>
  );
  const tick = (name: "petsAllowed" | "smokingAllowed", label: string) => (
    <label className="flex items-center gap-3 khmer-safe">
      <input type="checkbox" className="checkbox" {...register(name)} />
      {t(label)}
    </label>
  );
  const waterUnit =
    billing?.waterBasis === "metered"
      ? "m³"
      : t("rateUnit_" + (billing?.waterBasis ?? "person"));
  const ownFee =
    billing?.lateFeeType === "fixed" || billing?.lateFeeType === "percentage";

  return (
    <Modal
      title={t(property ? "propEdit" : "propAdd")}
      onClose={close}
      className="max-w-4xl"
    >
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        noValidate
        onSubmit={handleSubmit(submit)}
      >
        <div className={grid}>
          {text("name", mustFill("propName"), {
            required: true,
            maxLength: 150,
          })}
          {choice(
            "type",
            mustFill("propType"),
            propertyTypes.map((type) => [type, t("propType_" + type)]),
          )}
          {choice(
            "status",
            mustFill("propStatus"),
            propertyStatuses.map((key) => [key, t("propStatus_" + key)]),
          )}
          {text("floors", mustFill("propFloors"), {
            required: true,
            inputMode: "numeric",
            maxLength: 3,
            error:
              errors.floors?.type === "used"
                ? t("fieldFloorsUsed", { floor: String(lowest) })
                : t("fieldFloors"),
          })}
          <div className="sm:col-span-2">
            {text("address", mustFill("propStreet"), {
              required: true,
              maxLength: 255,
            })}
            <div className="mt-2 grid gap-2">
              {locationPicker}
              {mapsKey && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline justify-self-start"
                  aria-expanded={mapOpen}
                  onClick={() => setMapOpen(!mapOpen)}
                >
                  {t(mapOpen ? "propHideMap" : "propPickOnMap")}
                </button>
              )}
              {mapsKey && mapOpen && (
                <MapPicker
                  apiKey={mapsKey}
                  latitude={currentLatitude}
                  longitude={currentLongitude}
                  onPick={setPoint}
                />
              )}
            </div>
          </div>
          <FormField
            label={mustFill("propProvince")}
            error={errors.province ? t("fieldRequired") : undefined}
          >
            {(controlProps) => (
              <Select
                {...controlProps}
                // A place saved in the other language still shows as selected.
                value={
                  matchedProvince?.[lang === "km" ? "km" : "en"] ??
                  currentProvince
                }
                onChange={(e) => {
                  setValue("province", e.target.value, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  setValue("district", "", { shouldDirty: true });
                  setValue("commune", "", { shouldDirty: true });
                }}
              >
                {provinceChoices.map(([value, label]) => (
                  <option key={value || "_empty"} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField
            label={mustFill("propDistrict")}
            error={errors.district ? t("fieldRequired") : undefined}
          >
            {(controlProps) => (
              <Select
                {...controlProps}
                value={
                  matchedDistrict?.[lang === "km" ? "km" : "en"] ??
                  currentDistrict
                }
                disabled={!currentProvince}
                onChange={(e) => {
                  setValue("district", e.target.value, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  setValue("commune", "", { shouldDirty: true });
                }}
              >
                {districtChoices.map(([value, label]) => (
                  <option key={value || "_empty"} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          {matchedDistrict && communeOptions.length === 0 ? (
            text("commune", t("propCommune"), { maxLength: 100 })
          ) : (
            <FormField label={t("propCommune")}>
              {(controlProps) => (
                <Select
                  {...controlProps}
                  value={
                    matchedCommune?.[lang === "km" ? "km" : "en"] ??
                    currentCommune
                  }
                  disabled={!currentDistrict}
                  onChange={(e) =>
                    setValue("commune", e.target.value, { shouldDirty: true })
                  }
                >
                  {communeChoices.map(([value, label]) => (
                    <option key={value || "_empty"} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          )}
          {text("country", mustFill("propCountry"), {
            required: true,
            maxLength: 100,
          })}
          {text("ownerName", mustFill("propOwnerName"), {
            required: true,
            maxLength: 150,
          })}
          {text("ownerPhone", mustFill("propOwnerPhone"), {
            required: true,
            type: "tel",
            maxLength: 20,
          })}
          {text("ownerTelegram", t("propOwnerTelegram"), {
            maxLength: 64,
            hint: t("propOwnerTelegramHint"),
          })}
          {text("ownerEmail", t("propOwnerEmail"), {
            type: "email",
            maxLength: 150,
          })}
          {choice("ownerSex", t("propOwnerSex"), [
            ["", t("regGenderSelect")],
            ...genders.map((g) => [g, t("regGender_" + g)] as [string, string]),
          ])}
          {text("ownerYear", t("propOwnerYear"), {
            inputMode: "numeric",
            maxLength: 4,
          })}
          {text("ownerNationalId", t("propOwnerNationalId"), {
            maxLength: 60,
          })}
          <div className="sm:col-span-2 lg:col-span-3">
            <span className="mb-1.5 block text-sm font-medium">
              {t("propOwnerAddress")}
            </span>
            {mapsKey && (
              <OwnerLocationButton
                apiKey={mapsKey}
                language={lang}
                address={ownerAddress}
                onFill={(value) =>
                  setValue("ownerAddress", value, { shouldDirty: true })
                }
              />
            )}
            <CambodiaAddressInput
              value={ownerAddress}
              onChange={(value) =>
                setValue("ownerAddress", value, { shouldDirty: true })
              }
            />
          </div>
        </div>
        {canBill && (
          <div className={grid + " border-t border-base-300 pt-4"}>
            {choice(
              "billing.currency",
              mustFill("propCurrency"),
              currencies.map((code) => [code, code]),
            )}
            {text(
              "billing.electricityRate",
              <span className={required}>
                {t("propElectricityRate")} ({currency}/kWh)
              </span>,
              { required: true, ...number },
            )}
            {text("billing.dueDay", mustFill("propDueDay"), {
              required: true,
              inputMode: "numeric",
              maxLength: 2,
              hint: t("propDueDayHint"),
            })}
            {choice(
              "billing.waterBasis",
              mustFill("propWaterBasis"),
              waterBases.map((basis) => [basis, t("propWaterBasis_" + basis)]),
            )}
            {text(
              "billing.waterRate",
              <span className={required}>
                {t("propWaterRate")} ({currency}/{waterUnit})
              </span>,
              { required: true, ...number },
            )}
          </div>
        )}
        {property && canBill && (
          <p className="text-sm text-secondary-text khmer-safe">
            {t("propRatesNote")}
          </p>
        )}

        <Section title={t("propPanelPlace")} {...panel("place")}>
          <div className={grid}>
            {text("code", t("propCode"), {
              required: !!property,
              maxLength: 32,
              className: "uppercase",
              hint: property ? undefined : t("propCodeHint"),
            })}
            {text("postalCode", t("propPostalCode"), { maxLength: 20 })}
            {text("latitude", t("propLatitude"), {
              inputMode: "text",
              maxLength: 12,
              placeholder: "11.556400",
            })}
            {text("longitude", t("propLongitude"), {
              inputMode: "text",
              maxLength: 12,
              placeholder: "104.928200",
            })}
            {text("mapsUrl", t("propMapsUrl"), { type: "url", maxLength: 500 })}
          </div>
          {locationPicker}
          {area("description", "propDescription", 1000)}
        </Section>
        <Section title={t("propPanelContacts")} {...panel("contacts")}>
          <div className={grid}>
            {text("managerName", t("propManagerName"), { maxLength: 150 })}
            {text("managerPhone", t("propManagerPhone"), {
              type: "tel",
              maxLength: 20,
            })}
            {text("managerEmail", t("propManagerEmail"), {
              type: "email",
              maxLength: 150,
            })}
            {text("emergencyContact", t("propEmergency"), {
              type: "tel",
              maxLength: 20,
            })}
          </div>
        </Section>
        {canBill && (
          <Section
            title={t("propPanelTerms")}
            note={t("propFeesNote")}
            {...panel("terms")}
          >
            <div className={grid}>
              {feeNames.map((name) =>
                text(
                  `billing.${name}`,
                  `${t("propFee_" + name)} (${currency})`,
                  {
                    ...number,
                    error: t(currency === "KHR" ? "fieldFeeKhr" : "fieldFee"),
                  },
                ),
              )}
              {text("billing.depositMonths", t("propDepositMonths"), {
                ...number,
                hint: t("propDepositMonthsHint"),
              })}
              {choice(
                "billing.lateFeeType",
                t("propLateFee"),
                lateFeeTypes.map((type) => [type, t("propLateFee_" + type)]),
                t("propLateFeeHint"),
              )}
              {ownFee &&
                text(
                  "billing.lateFeeValue",
                  `${t("propLateFeeValue")} (${billing?.lateFeeType === "percentage" ? "%" : currency})`,
                  number,
                )}
              {ownFee &&
                text("billing.graceDays", t("propGraceDays"), {
                  inputMode: "numeric",
                  maxLength: 2,
                })}
            </div>
            <h3 className="font-semibold khmer-safe">{t("propPayment")}</h3>
            <div className={grid}>
              {text("billing.bankName", t("propBankName"), { maxLength: 100 })}
              {text("billing.accountName", t("propAccountName"), {
                maxLength: 100,
              })}
              {text("billing.accountNumber", t("propAccountNumber"), {
                maxLength: 64,
              })}
            </div>
            {area(
              "billing.paymentNote",
              "propPaymentNote",
              500,
              t("propPaymentHint"),
            )}
          </Section>
        )}
        <Section title={t("propPanelRules")} {...panel("rules")}>
          <fieldset>
            <legend className="mb-2 khmer-safe">{t("propAmenities")}</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {amenities.map((key) => (
                <label key={key} className="flex items-center gap-3 khmer-safe">
                  <input
                    type="checkbox"
                    className="checkbox"
                    value={key}
                    {...register("amenities")}
                  />
                  {t("propAmenity_" + key)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className={grid + " items-end"}>
            {text("curfew", t("propCurfew"), {
              type: "time",
              hint: t("propCurfewHint"),
            })}
            {tick("petsAllowed", "propPetsAllowed")}
            {tick("smokingAllowed", "propSmokingAllowed")}
          </div>
          {area("houseRules", "propHouseRules", 5000, t("propHouseRulesHint"))}
        </Section>
        <p className="text-sm text-secondary-text khmer-safe">
          {t(property ? "propFilesEditNote" : "propFilesNote")}
        </p>
        {save.error && (
          <Alert>{t(propertyErrorKey(save.error, "propConflict"))}</Alert>
        )}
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
