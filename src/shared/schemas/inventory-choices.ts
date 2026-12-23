import { z } from "zod";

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
export const fields = [
  "locations",
  "suppliers",
  "categories",
  "subcategories",
  "units",
  "brands",
] as const;
export type ChoiceField = (typeof fields)[number];
export const choiceLabels = {
  locations: "invStorage",
  suppliers: "invPreferred",
  categories: "invFieldCategory",
  subcategories: "invSub",
  units: "invFieldUnit",
  brands: "invBrand",
};
export const limits = {
  locations: 100,
  suppliers: 120,
  categories: 80,
  subcategories: 80,
  units: 20,
  brands: 100,
};
const version = z.number().int().nonnegative().max(2147483647);
function values(field: ChoiceField) {
  return z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(limits[field])
        .regex(/^[^\r\n]+$/),
    )
    .min(field === "units" ? 1 : 0)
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
  locations: values("locations").optional(),
  suppliers: values("suppliers").optional(),
  categories: values("categories").optional(),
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
      values(v.field).safeParse(v.values).success,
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
