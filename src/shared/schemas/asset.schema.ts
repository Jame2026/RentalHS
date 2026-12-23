import { thumbnailSchema } from "./inventory.schema.ts";
import { z } from "zod";
import { currencies } from "../constants/currencies.ts";
import { localDate } from "../utils/date.ts";
import { dateSchema, idSchema } from "../utils/validation.ts";

export const assetCategories = [
  "APPLIANCE",
  "FURNITURE",
  "ACCESS_SECURITY",
  "UTILITY_FITTING",
  "KITCHENWARE",
  "OTHER",
] as const;
const assetCategorySchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\r\n]+$/);
export type AssetCategory = z.infer<typeof assetCategorySchema>;

export function assetCategoryLabel(value: string, t: (key: string) => string) {
  return assetCategories.some((code) => code === value)
    ? t("assetCategory_" + value)
    : value;
}

export const assetTrackingModes = ["INDIVIDUAL", "BULK"] as const;
export type AssetTrackingMode = (typeof assetTrackingModes)[number];

export const assetLocationTypes = ["ROOM", "COMMON_AREA", "STORAGE"] as const;
export type AssetLocationType = (typeof assetLocationTypes)[number];

export const assetConditions = [
  "NEW",
  "GOOD",
  "FAIR",
  "DAMAGED",
  "BROKEN",
  "LOST",
] as const;
export type AssetCondition = (typeof assetConditions)[number];

export const assetTrackingStatuses = [
  "IN_USE",
  "IN_STORAGE",
  "UNDER_REPAIR",
  "DISPOSED",
] as const;
export type AssetTrackingStatus = (typeof assetTrackingStatuses)[number];

export const assetTransferReasons = [
  "NEW_DEPLOYMENT",
  "ROOM_SWAP",
  "TENANT_REQUEST",
  "REPAIR_OUT",
  "REPAIR_RETURN",
  "RETIRED",
  "OTHER",
] as const;

export const allowedStatusTransitions: Record<
  AssetTrackingStatus,
  readonly AssetTrackingStatus[]
> = {
  IN_STORAGE: ["IN_USE", "UNDER_REPAIR", "DISPOSED"],
  IN_USE: ["IN_STORAGE", "UNDER_REPAIR", "DISPOSED"],
  UNDER_REPAIR: ["IN_USE", "IN_STORAGE", "DISPOSED"],
  DISPOSED: [],
};

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().nullable();
const optionalMoney = z
  .union([
    z
      .string()
      .trim()
      .regex(/^\d{1,8}(\.\d{1,2})?$/),
    z.literal(""),
  ])
  .optional()
  .nullable();
const urlList = z.array(z.url().max(500)).max(20).default([]);
const optionalPastDate = dateSchema
  .refine((value) => value <= localDate(), {
    message: "Date cannot be in the future",
  })
  .optional()
  .nullable();

const baseAssetFields = {
  roomId: idSchema.optional().nullable(),
  assetTag: optionalText(50),
  serialNumber: optionalText(100),
  name: z.string().trim().min(1).max(150),
  category: assetCategorySchema,
  trackingMode: z.enum(assetTrackingModes).default("INDIVIDUAL"),
  brand: optionalText(80),
  model: optionalText(80),
  locationType: z.enum(assetLocationTypes),
  locationDetail: optionalText(150),
  quantity: z.coerce.number().int().min(0).max(100_000).default(1),
  condition: z.enum(assetConditions).default("NEW"),
  trackingStatus: z.enum(assetTrackingStatuses).default("IN_USE"),
  currency: z.enum(currencies).optional(),
  purchaseDate: optionalPastDate,
  purchasePrice: optionalMoney,
  replacementCost: optionalMoney,
  usefulLifeMonths: z.coerce
    .number()
    .int()
    .min(1)
    .max(1200)
    .optional()
    .nullable(),
  warrantyExpiryDate: dateSchema.optional().nullable(),
  supplierName: optionalText(120),
  receiptUrl: z.url().max(500).optional().nullable(),
  serviceIntervalDays: z.coerce
    .number()
    .int()
    .min(1)
    .max(3650)
    .optional()
    .nullable(),
  lastServiceDate: optionalPastDate,
  nextServiceDate: dateSchema.optional().nullable(),
  photoUrls: z.union([urlList, z.tuple([thumbnailSchema])]).default([]),
  isTenantOwned: z.boolean().default(false),
  notes: optionalText(1000),
};

function refineAssetRules(
  data: {
    trackingMode: AssetTrackingMode;
    quantity: number;
    locationType: AssetLocationType;
    roomId?: string | null;
    locationDetail?: string | null;
    purchaseDate?: string | null;
    warrantyExpiryDate?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if (data.trackingMode === "INDIVIDUAL" && data.quantity !== 1) {
    ctx.addIssue({
      code: "custom",
      path: ["quantity"],
      message: "INDIVIDUAL assets must have quantity equal to 1",
    });
  }
  if (data.locationType === "ROOM") {
    if (!data.roomId) {
      ctx.addIssue({
        code: "custom",
        path: ["roomId"],
        message: "roomId is required when locationType is ROOM",
      });
    }
  } else {
    if (data.roomId) {
      ctx.addIssue({
        code: "custom",
        path: ["roomId"],
        message: "roomId must be empty when locationType is not ROOM",
      });
    }
    if (!data.locationDetail?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["locationDetail"],
        message: "locationDetail is required for COMMON_AREA or STORAGE",
      });
    }
  }
  if (
    data.purchaseDate &&
    data.warrantyExpiryDate &&
    data.warrantyExpiryDate < data.purchaseDate
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["warrantyExpiryDate"],
      message: "warrantyExpiryDate must be on or after purchaseDate",
    });
  }
}

export const assetCreateSchema = z
  .strictObject({
    propertyId: idSchema,
    ...baseAssetFields,
  })
  .superRefine(refineAssetRules);
export type AssetCreateInput = z.infer<typeof assetCreateSchema>;

export const assetUpdateSchema = z
  .strictObject({
    ...baseAssetFields,
    version: z.iso.datetime(),
  })
  .superRefine(refineAssetRules);
export type AssetUpdateInput = z.infer<typeof assetUpdateSchema>;

export const assetQuerySchema = z.strictObject({
  roomId: idSchema.optional(),
  category: assetCategorySchema.optional(),
  locationType: z.enum(assetLocationTypes).optional(),
  condition: z.enum(assetConditions).optional(),
  trackingStatus: z.enum(assetTrackingStatuses).optional(),
  assetTag: z.string().trim().max(50).optional(),
  dueForService: z.enum(["true", "1"]).optional(),
});
export type AssetQuery = z.infer<typeof assetQuerySchema>;

export const assetTransferSchema = z
  .strictObject({
    quantityMoved: z.coerce.number().int().min(1).max(100_000).default(1),
    toLocationType: z.enum(assetLocationTypes),
    toRoomId: idSchema.optional().nullable(),
    toLocationDetail: optionalText(150),
    reason: z.enum(assetTransferReasons),
    notes: optionalText(500),
  })
  .superRefine((data, ctx) => {
    if (data.toLocationType === "ROOM" && !data.toRoomId) {
      ctx.addIssue({
        code: "custom",
        path: ["toRoomId"],
        message: "toRoomId is required when moving to a room",
      });
    }
    if (data.toLocationType !== "ROOM" && data.toRoomId) {
      ctx.addIssue({
        code: "custom",
        path: ["toRoomId"],
        message: "toRoomId must be empty for COMMON_AREA or STORAGE",
      });
    }
    if (data.toLocationType !== "ROOM" && !data.toLocationDetail?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["toLocationDetail"],
        message: "toLocationDetail is required for COMMON_AREA or STORAGE",
      });
    }
  });
export type AssetTransferInput = z.infer<typeof assetTransferSchema>;
