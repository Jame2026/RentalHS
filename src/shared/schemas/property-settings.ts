import { z } from "zod";
import {
  amenities,
  laterFields,
  propertySchema,
  type PropertyInput,
} from "./property.schema.ts";
import sheetLists from "../constants/property-lists.json";
import km from "../../../messages/km/properties.json";
import en from "../../../messages/en/properties.json";

export const settingsSections = [
  "",
  "ព័ត៌មានចាំបាច់ / Required Info",
  "ទីតាំង / Location",
  "ម្ចាស់ និងអ្នកគ្រប់គ្រង / Owner & Manager Contacts",
  "អត្រាទឹកភ្លើង / Default Utility Rates",
  "ថ្លៃសេវា / Standard Fees",
  "ព័ត៌មានធនាគារ / Payment Bank Info",
  "បរិក្ខារ / Amenities",
  "វិន័យផ្ទះ / House Rules",
];
// Browser-safe snapshot of the template's Lists columns, verified by the workbook test.
// Normalize captions for the existing Prisma enums. User uploads cannot extend these lists.
export const lists: Record<string, readonly string[]> = Object.fromEntries(
  Object.entries(sheetLists).map(([key, captions]) => [
    key,
    key === "billing.currency" || key === "flag"
      ? captions
      : captions.map((s) => s.toLowerCase().replaceAll(" ", "_")),
  ]),
);
export const displayOption = (s: string) =>
  s.charAt(0).toUpperCase() + s.slice(1).replaceAll("_", " ");
type Label = keyof typeof km & keyof typeof en;
function field(
  section: number,
  key: string,
  label: Label,
  required = false,
  initial = "",
  flag = false,
) {
  return {
    section,
    key,
    required,
    initial: flag ? "No" : initial,
    flag,
    choices: flag ? lists.flag : lists[key],
    labelKey: key === "name" ? "propFormName" : label,
    label:
      km[label] +
      (required ? " *" : "") +
      " / " +
      (key === "name" ? "Property Name" : en[label]),
  };
}
export const settingsFields = [
  field(0, "code", "propCode"),
  field(1, "name", "propName", true),
  field(1, "nameKm", "propNameKm"),
  field(1, "type", "propType", true, "room_rental"),
  field(1, "status", "propStatus", true, "active"),
  field(1, "floors", "propFloors", true, "1"),
  field(2, "address", "propStreet", true),
  field(2, "district", "propDistrict", true),
  field(2, "province", "propProvince", true),
  field(2, "country", "propCountry", true, "Cambodia"),
  field(2, "commune", "propCommune"),
  field(2, "postalCode", "propPostalCode"),
  field(3, "ownerName", "propOwnerName", true),
  field(3, "ownerPhone", "propOwnerPhone", true),
  field(3, "ownerEmail", "propOwnerEmail"),
  field(3, "managerName", "propManagerName"),
  field(3, "managerPhone", "propManagerPhone"),
  field(3, "managerEmail", "propManagerEmail"),
  field(4, "billing.currency", "propCurrency", true, "USD"),
  field(4, "billing.electricityRate", "propElectricityRate", true),
  field(4, "billing.waterBasis", "propWaterBasis", true, "metered"),
  field(4, "billing.waterRate", "propWaterRate", true),
  field(4, "billing.dueDay", "propDueDay", true),
  field(5, "billing.depositMonths", "propDepositMonths", false, "1"),
  ...(
    ["trashFee", "wifiFee", "motorbikeFee", "carFee", "commonFee"] as const
  ).map((k) => field(5, "billing." + k, `propFee_${k}`)),
  field(6, "billing.bankName", "propBankName"),
  field(6, "billing.accountName", "propAccountName"),
  field(6, "billing.accountNumber", "propAccountNumber"),
  ...amenities.map((k) =>
    field(7, "amenities." + k, `propAmenity_${k}`, false, "", true),
  ),
  field(8, "curfew", "propCurfew"),
  field(8, "petsAllowed", "propPetsAllowed", false, "", true),
  field(8, "smokingAllowed", "propSmokingAllowed", false, "", true),
  field(8, "houseRules", "propHouseRules"),
];
export type SettingsValues = Record<string, string>;
export type FieldError = { key: string; message: string };
export function settingsValues(profile?: PropertyInput): SettingsValues {
  return Object.fromEntries(
    settingsFields.map(({ key, initial, flag }) => {
      // A new property starts blank so every field shows its placeholder.
      if (!profile) return [key, flag ? initial : ""];
      const [part, sub] = key.split(".");
      const value =
        part === "amenities"
          ? profile.amenities.some((k) => k === sub)
          : part === "billing"
            ? profile.billing?.[
                sub as keyof NonNullable<PropertyInput["billing"]>
              ]
            : profile[part as keyof PropertyInput];
      return [key, flag ? (value ? "Yes" : "No") : String(value ?? "")];
    }),
  );
}

const flagSchema = z.enum(sheetLists.flag).transform((v) => v === "Yes");
export const amenityMapSchema = z.record(z.enum(amenities), z.boolean());
const scalar = z.union([z.string(), z.number().finite()]).transform(String);
const settingsInput = z.strictObject({
  code: z.string().default(""),
  name: z.string(),
  nameKm: z.string().optional(),
  type: z.string(),
  status: z.string(),
  floors: scalar,
  address: z.string(),
  district: z.string(),
  province: z.string(),
  country: z.string().default("Cambodia"),
  commune: z.string().default(""),
  postalCode: z.string().default(""),
  ownerName: z.string(),
  ownerPhone: z.string(),
  ownerEmail: z.string().default(""),
  managerName: z.string().default(""),
  managerPhone: z.string().default(""),
  managerEmail: z.string().optional(),
  billing: z.strictObject({
    currency: z.string(),
    electricityRate: scalar,
    waterBasis: z.string(),
    waterRate: scalar,
    dueDay: scalar,
    depositMonths: scalar.default("1"),
    trashFee: scalar.default(""),
    wifiFee: scalar.default(""),
    motorbikeFee: scalar.default(""),
    carFee: scalar.default(""),
    commonFee: scalar.default(""),
    bankName: z.string().default(""),
    accountName: z.string().default(""),
    accountNumber: z.string().default(""),
  }),
  amenities: z.partialRecord(z.enum(amenities), z.boolean()).default({}),
  curfew: z.string().default(""),
  petsAllowed: z.boolean().default(false),
  smokingAllowed: z.boolean().default(false),
  houseRules: z.string().default(""),
});
export const propertySettingsSchema = settingsInput.transform((input, ctx) => {
  const values: SettingsValues = {};
  for (const { key, flag } of settingsFields) {
    const [group, sub] = key.split(".");
    const v =
      group === "billing"
        ? input.billing[sub as keyof typeof input.billing]
        : group === "amenities"
          ? input.amenities[sub as keyof typeof input.amenities]
          : input[key as keyof typeof input];
    // Left out, the saved value stays as it is.
    if (v === undefined && !flag) continue;
    values[key] = flag ? (v ? "Yes" : "No") : String(v);
  }
  const result = validateSettings(values);
  for (const issue of result.errors)
    ctx.addIssue({
      code: "custom",
      path: issue.key.split("."),
      message: issue.message,
    });
  return result.data ?? z.NEVER;
});
export function settingsRecord(profile: PropertyInput) {
  const values = settingsValues(profile);
  const record: Record<string, unknown> = {},
    billing: Record<string, unknown> = {},
    flags: Record<string, boolean> = {};
  for (const { key, flag } of settingsFields) {
    const [group, sub] = key.split(".");
    if (group === "billing")
      billing[sub] =
        sub === "dueDay" && values[key] ? Number(values[key]) : values[key];
    else if (group === "amenities") flags[sub] = values[key] === "Yes";
    else
      record[key] = flag
        ? values[key] === "Yes"
        : key === "floors"
          ? Number(values[key])
          : values[key];
  }
  return {
    ...record,
    billing: profile.billing ? billing : null,
    amenities: flags,
  };
}
export function validateSettings(
  values: SettingsValues,
  previous?: PropertyInput,
): { errors: FieldError[]; data?: PropertyInput } {
  const errors: FieldError[] = [];
  const record: Record<string, unknown> = {
    description: "",
    latitude: "",
    longitude: "",
    mapsUrl: "",
    emergencyContact: "",
    ...previous,
  };
  const billing: Record<string, unknown> = {
    graceDays: "",
    lateFeeType: "none",
    lateFeeValue: "",
    paymentNote: "",
    ...previous?.billing,
  };
  const flags: Record<string, boolean> = {};
  for (const { key, flag, choices, initial } of settingsFields) {
    if (laterFields.includes(key) && values[key] === undefined) continue;
    const [group, sub] = key.split(".");
    let value = values[key]?.trim() ?? "";
    if (flag) {
      const parsed = flagSchema.safeParse(value || "No");
      if (!parsed.success) errors.push({ key, message: "Choose Yes or No" });
      const enabled = parsed.data ?? false;
      if (group === "amenities") flags[sub] = enabled;
      else record[key] = enabled;
      continue;
    }
    if (choices)
      value =
        choices.find(
          (c) => displayOption(c).toLowerCase() === value.toLowerCase(),
        ) ?? value;
    if (key === "billing.depositMonths" && !value) value = initial;
    if (group === "billing") billing[sub] = value;
    else record[key] = value;
  }
  const map = amenityMapSchema.parse(flags);
  record.amenities = amenities.filter((k) => map[k]);
  record.billing = billing;
  const parsed = propertySchema.safeParse(record);
  if (!parsed.success)
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      errors.push({
        key,
        message: !values[key]?.trim() ? "Required" : issue.message,
      });
    }
  if (previous && !values.code?.trim())
    errors.push({ key: "code", message: "Required" });
  return parsed.success && !errors.length
    ? { data: parsed.data, errors }
    : { errors };
}
