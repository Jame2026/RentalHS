import { z } from "zod";
import { currencies } from "../constants/currencies.ts";
import type { RoomStatus } from "../enums/room-status.ts";
import type { Currency } from "../types/currency.types.ts";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { idSchema } from "../utils/validation.ts";
import { tenantLabel } from "./tenant.schema.ts";

// Text as a form submits it. Khmer digits are accepted, and no float touches
// the rent.
const digits = z.string().trim().transform(fromKhmerNumber);
const serial = z.string().trim().max(50);
export const roomKinds = [
  "Standard",
  "AC Room",
  "Studio",
  "Family",
  "VIP",
  "Shophouse",
] as const;
export const furnishings = [
  "UNFURNISHED",
  "SEMI_FURNISHED",
  "FULLY_FURNISHED",
] as const;
const count = digits.pipe(
  z
    .string()
    .regex(/^\d{1,5}$/)
    .refine((v) => Number(v) <= 32767),
);
const amount = digits.pipe(z.string().regex(/^\d{1,8}(\.\d{1,2})?$/));
const rate = digits.pipe(z.string().regex(/^\d{1,6}(\.\d{1,4})?$/));
const photo = z
  .string()
  .trim()
  .max(500)
  .pipe(z.url({ protocol: /^https?$/ }));
const blank = z.literal("");
export const galleryUrls = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

export const roomSchema = z
  .strictObject({
    propertyId: idSchema,
    unit: z.string().trim().min(1).max(32),
    floor: digits.pipe(z.string().regex(/^\d{1,3}$/)),
    roomTypeId: idSchema,
    // The most people who may live there.
    capacity: count.refine((v) => Number(v) > 0),
    rent: amount,
    defaultDeposit: amount.optional(),
    status: z.enum(["available", "maintenance"]).optional(),
    areaSqm: digits
      .pipe(
        z
          .string()
          .regex(/^\d{1,4}(\.\d{1,2})?$/)
          .refine((v) => Number(v) > 0),
      )
      .or(blank)
      .optional(),
    bedCount: count.or(blank).optional(),
    bathroomCount: count.or(blank).optional(),
    hasBalcony: z.boolean().optional(),
    hasKitchen: z.boolean().optional(),
    furnishingStatus: z.enum(furnishings).optional(),
    electricityRateOverride: rate.or(blank).optional(),
    waterRateOverride: rate.or(blank).optional(),
    trashFeeOverride: amount.or(blank).optional(),
    wifiFeeOverride: amount.or(blank).optional(),
    lastElectricReading: amount.or(blank).optional(),
    lastWaterReading: amount.or(blank).optional(),
    lastMeterReadingDate: z.iso.date().or(blank).optional(),
    coverImageUrl: photo.or(blank).optional(),
    galleryImages: z
      .string()
      .max(10020)
      .refine((v) => z.array(photo).max(20).safeParse(galleryUrls(v)).success)
      .optional(),
    currency: z.enum(currencies),
    electricityMeter: serial,
    waterMeter: serial,
    notes: z.string().trim().max(500),
    // Someone moving in today at the listed rate, or empty.
    tenant: tenantLabel,
  })
  .superRefine((value, context) => {
    const invalid = (path: string) =>
      context.addIssue({
        code: "custom",
        path: [path],
        message: "Invalid room value",
      });
    if (value.currency === "KHR")
      for (const key of [
        "rent",
        "defaultDeposit",
        "trashFeeOverride",
        "wifiFeeOverride",
      ] as const)
        if (value[key]?.includes(".")) invalid(key);
    if (value.lastElectricReading && !value.electricityMeter)
      invalid("electricityMeter");
    if (value.lastWaterReading && !value.waterMeter) invalid("waterMeter");
    if (
      value.lastMeterReadingDate &&
      !value.waterMeter &&
      !value.electricityMeter
    )
      invalid("lastMeterReadingDate");
    if (value.tenant && (value.status === "maintenance" || !Number(value.rent)))
      invalid("tenant");
    if (value.waterMeter && value.waterMeter === value.electricityMeter)
      context.addIssue({
        code: "custom",
        path: ["waterMeter"],
        message: "Meters need different numbers",
      });
  });
export type RoomInput = z.infer<typeof roomSchema>;

export const roomMaintenanceSchema = z.strictObject({
  maintenance: z.boolean(),
});

// A room as the lists, the dashboard and the tenant pages use it.
export type Rental = {
  id: string;
  unit: string;
  property?: string;
  floor?: number;
  type?: string | null;
  coverImageUrl?: string | null;
  capacity?: number | null;
  // The tenant on the active contract, who may move in later.
  tenant: string;
  tenantKm?: string;
  // Set only when the reader may open this tenant's ledger.
  ledgerTenantId?: string;
  rentMinor: string;
  currency: Currency;
  status: RoomStatus;
  movesIn: string | null;
};
