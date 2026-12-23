import { z } from "zod";

import {
  assetTrackingModes,
  assetConditions,
  assetTrackingStatuses,
} from "./asset.schema.ts";

export const assetFields = {
  trackingModes: { options: assetTrackingModes, prefix: "assetMode_" },
  conditions: { options: assetConditions, prefix: "assetCondition_" },
  trackingStatuses: { options: assetTrackingStatuses, prefix: "assetStatus_" },
};

export function canDefault(value: string) {
  return value !== "LOST" && value !== "DISPOSED";
}

function assetValues<T extends readonly [string, ...string[]]>(options: T) {
  return z
    .array(z.enum(options))
    .min(1)
    .max(options.length)
    .refine(
      (items) => canDefault(items[0]) && new Set(items).size === items.length,
    );
}
const fixedSchemas = {
  trackingModes: assetValues(assetTrackingModes),
  conditions: assetValues(assetConditions),
  trackingStatuses: assetValues(assetTrackingStatuses),
};

export const stockGroups = [
  "Electrical",
  "Cleaning Supplies",
  "Toiletries",
  "Bedding & Linen",
  "Kitchen Supplies",
  "Maintenance",
  "Office Supplies",
  "Guest Amenities",
  "Safety Supplies",
  "Other",
];
export const stockUnits = [
  "Piece",
  "Pack",
  "Box",
  "Bottle",
  "Roll",
  "Pair",
  "Set",
  "Bag",
  "kg",
  "L",
  "m",
];
// Each form reads only its own lists; none is shared.
export const formFields = {
  stock: [
    "locations",
    "suppliers",
    "categories",
    "subcategories",
    "units",
    "brands",
  ],
  asset: ["assetCategories", "trackingModes", "conditions", "trackingStatuses"],
} as const;
export const fields = [...formFields.stock, ...formFields.asset] as const;
export type ChoiceField = (typeof fields)[number];
export function isAssetField(
  field: ChoiceField,
): field is keyof typeof assetFields {
  return field in assetFields;
}
export const choiceLabels = {
  locations: "invStorage",
  suppliers: "invPreferred",
  categories: "invStockCategories",
  assetCategories: "invAssetCategories",
  trackingModes: "assetFieldTrackingMode",
  conditions: "assetFieldCondition",
  trackingStatuses: "assetFieldStatus",
  subcategories: "invSub",
  units: "invFieldUnit",
  brands: "invBrand",
};
export const limits = {
  locations: 100,
  suppliers: 120,
  categories: 80,
  assetCategories: 80,
  subcategories: 80,
  units: 20,
  brands: 100,
};
const version = z.number().int().nonnegative().max(2147483647);
function values(field: keyof typeof limits) {
  return z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(limits[field])
        .regex(/^[^\r\n]+$/),
    )
    .min(field === "units" || field === "assetCategories" ? 1 : 0)
    .max(200)
    .refine(
      (items) =>
        new Set(items.map((v) => v.toLowerCase())).size === items.length,
    );
}
const subgroups = z
  .array(
    z.strictObject({
      category: z.string().trim().min(1).max(80),
      items: values("subcategories"),
    }),
  )
  .max(200);
export const choiceSchema = z.strictObject({
  version,
  trackingModes: fixedSchemas.trackingModes.optional(),
  conditions: fixedSchemas.conditions.optional(),
  trackingStatuses: fixedSchemas.trackingStatuses.optional(),
  locations: values("locations").optional(),
  suppliers: values("suppliers").optional(),
  categories: values("categories").optional(),
  assetCategories: values("assetCategories").optional(),
  units: values("units").optional(),
  brands: values("brands").optional(),
  subcategories: subgroups.optional(),
});
export type Choices = z.infer<typeof choiceSchema>;
export const changeSchema = z
  .strictObject({
    version,
    field: z.enum(fields),
    category: z.string().trim().min(1).max(80).optional(),
    values: z.array(z.string()).max(200),
  })
  .refine(
    (v) =>
      (v.field === "subcategories") === !!v.category &&
      (isAssetField(v.field)
        ? fixedSchemas[v.field]
        : values(v.field)
      ).safeParse(v.values).success,
  );
export type ChoiceChange = z.infer<typeof changeSchema>;
export function updateChoices(current: Choices, change: ChoiceChange) {
  if (current.version !== change.version) return null;
  const { field, category } = change;
  const next =
    field === "subcategories"
      ? [
          ...(current.subcategories ?? []).filter(
            (g) => g.category !== category,
          ),
          { category, items: change.values },
        ]
      : change.values;
  return (
    choiceSchema.safeParse({
      ...current,
      version: current.version + 1,
      [field]: next,
    }).data ?? null
  );
}
