import { z } from "zod";
import { genders } from "./tenant-registration.schema.ts";
import { currencies } from "../constants/currencies.ts";
import { roomStatuses } from "../constants/statuses.ts";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { dateSchema } from "../utils/validation.ts";
import { parseTelegram } from "../utils/telegram.ts";
import { phone } from "./tenant-registration.schema.ts";

export const propertyTypes = [
  "room_rental",
  "apartment",
  "house",
  "villa",
  "condo",
  "mixed",
] as const;
export type PropertyType = (typeof propertyTypes)[number];
export const propertyStatuses = [
  "active",
  "inactive",
  "under_construction",
  "maintenance",
] as const;
export type PropertyStatus = (typeof propertyStatuses)[number];
// By meter, by person living there, or one amount for each room.
export const waterBases = ["metered", "person", "room"] as const;
export type RateBasis = (typeof waterBases)[number];
// "default" follows the rule in settings.
export const lateFeeTypes = ["none", "fixed", "percentage", "default"] as const;
export const amenities = [
  "parking",
  "elevator",
  "cctv",
  "wifi",
  "laundry_area",
  "security_guard",
  "backup_generator",
  "swimming_pool",
] as const;
export const roomsPerPage = 25;

// Text as a form submits it, so no float touches money or rates. Khmer digits
// are accepted, and an empty optional value is an empty string.
const digits = z.string().trim().transform(fromKhmerNumber);
const typed = (pattern: RegExp) => digits.pipe(z.string().regex(pattern));
const optional = <T extends z.ZodType<string, string>>(schema: T) =>
  z.union([z.literal(""), schema]);
const text = (max: number, min = 0) => z.string().trim().min(min).max(max);
const rate = typed(/^\d{1,6}(\.\d{1,4})?$/);
const money = typed(/^\d{1,8}(\.\d{1,2})?$/);
const coordinate = (limit: number) =>
  optional(
    typed(/^-?\d{1,3}(\.\d{1,6})?$/).refine(
      (value) => Math.abs(Number(value)) <= limit,
    ),
  );

const billing = z
  .strictObject({
    currency: z.enum(currencies),
    electricityRate: rate,
    waterBasis: z.enum(waterBases),
    waterRate: rate,
    // Empty is no fee.
    trashFee: optional(money),
    wifiFee: optional(money),
    motorbikeFee: optional(money),
    carFee: optional(money),
    commonFee: optional(money),
    dueDay: typed(/^([1-9]|[12]\d|3[01])$/),
    graceDays: optional(typed(/^([0-8]?\d|90)$/)),
    lateFeeType: z.enum(lateFeeTypes),
    lateFeeValue: optional(money),
    depositMonths: optional(typed(/^\d{1,2}(\.\d{1,2})?$/)),
    bankName: text(100),
    accountName: text(100),
    accountNumber: text(64),
    paymentNote: text(500),
  })
  .superRefine((value, context) => {
    const reject = (path: string, message: string) =>
      context.addIssue({ code: "custom", path: [path], message });
    const own =
      value.lateFeeType === "fixed" || value.lateFeeType === "percentage";
    if (own && !/[1-9]/.test(value.lateFeeValue))
      reject("lateFeeValue", "Enter the late fee");
    if (value.lateFeeType === "percentage" && Number(value.lateFeeValue) > 100)
      reject("lateFeeValue", "At most 100%");
    if (value.currency !== "KHR") return;
    for (const key of [
      "trashFee",
      "wifiFee",
      "motorbikeFee",
      "carFee",
      "commonFee",
    ] as const)
      if (value[key].includes(".")) reject(key, "Riel has no decimals");
    if (value.lateFeeType === "fixed" && value.lateFeeValue.includes("."))
      reject("lateFeeValue", "Riel has no decimals");
  });
export type PropertyBilling = z.infer<typeof billing>;

// Older workbooks and clients leave these out. The saved value then stays.
export const laterFields: readonly string[] = [
  "nameKm",
  "managerEmail",
  "ownerSex",
  "ownerYear",
  "ownerNationalId",
  "ownerAddress",
  "ownerTelegram",
];

const fields = {
  name: text(150, 2),
  // The name in Khmer. "name" is the English one.
  // Left out, the saved one stays.
  nameKm: text(150).optional(),
  type: z.enum(propertyTypes),
  status: z.enum(propertyStatuses),
  floors: typed(/^([1-9]\d?|100)$/),
  description: text(1000),
  address: text(255, 1),
  commune: text(100),
  district: text(100, 1),
  province: text(100, 1),
  postalCode: text(20),
  country: text(100, 1),
  latitude: coordinate(90),
  longitude: coordinate(180),
  mapsUrl: optional(z.url({ protocol: /^https?$/ }).max(500)),
  ownerName: text(150, 1),
  ownerPhone: phone,
  ownerEmail: optional(z.email().max(150)),
  ownerSex: z.union([z.literal(""), z.enum(genders)]).optional(),
  ownerYear: optional(typed(/^(19|20)\d{2}$/)).optional(),
  ownerNationalId: text(60).optional(),
  ownerAddress: text(300).optional(),
  // A username or a numeric ID, shown to the public.
  ownerTelegram: text(64)
    .refine((value) => !value || parseTelegram(value) !== null)
    .optional(),
  managerName: text(150),
  managerPhone: optional(phone),
  // Left out, the saved one stays.
  managerEmail: optional(z.email().max(150)).optional(),
  emergencyContact: optional(phone),
  amenities: z.array(z.enum(amenities)).max(amenities.length),
  curfew: optional(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)),
  petsAllowed: z.boolean(),
  smokingAllowed: z.boolean(),
  houseRules: text(5000),
  // Null leaves the rates, fees and payment details as they are. Only users
  // who may configure billing send them.
  billing: billing.nullable(),
};
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9-]{1,31}$/);
const wholePlace = (value: { latitude: string; longitude: string }) =>
  !value.latitude === !value.longitude;
const placeError = { path: ["longitude"], message: "Enter both coordinates" };

export const propertySchema = z
  .strictObject({
    ...fields,
    // Empty takes the next free code.
    code: z.union([z.literal(""), code]),
  })
  .refine(wholePlace, placeError);
export type PropertyInput = z.infer<typeof propertySchema>;

export const propertyUpdateSchema = z
  .strictObject({
    ...fields,
    code,
    // The saved version the edit started from.
    version: z.iso.datetime(),
  })
  .refine(wholePlace, placeError);
export type PropertyUpdateInput = z.infer<typeof propertyUpdateSchema>;

export const propertyFileKinds = [
  "cover",
  "gallery",
  "floor_plan",
  "legal",
  "payment_qr",
] as const;
export type PropertyFileKind = (typeof propertyFileKinds)[number];
export const maxPropertyFiles = 40;
export const imageTypes = ["image/jpeg", "image/png"];
// Plans and legal papers may also be PDF.
export const fileTypes = (kind: PropertyFileKind) =>
  kind === "floor_plan" || kind === "legal"
    ? [...imageTypes, "application/pdf"]
    : imageTypes;
export const propertyFileSchema = z
  .strictObject({
    kind: z.enum(propertyFileKinds),
    title: text(120),
    expiresOn: z.union([z.literal(""), dateSchema]),
  })
  .refine((value) => value.kind !== "legal" || value.title, {
    path: ["title"],
    message: "Name the document",
  });
export type PropertyFileInput = z.infer<typeof propertyFileSchema>;

export const propertyListSchema = z.strictObject({
  archived: z
    .enum(["1"])
    .optional()
    .transform((value) => !!value),
});

export const propertyRoomsSchema = z.strictObject({
  q: z.string().trim().max(80).default(""),
  status: z.enum(roomStatuses).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});
export type PropertyRoomsQuery = z.infer<typeof propertyRoomsSchema>;
