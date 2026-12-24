import { z } from "zod";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { dateSchema, idSchema } from "../utils/validation.ts";
import { billingPeriodSchema } from "./billing.schema.ts";

export const utilities = ["electricity", "water"] as const;
export type UtilityKind = (typeof utilities)[number];

// Decimal strings, so no float touches a reading. Khmer digits are accepted.
export const readingValue = z
  .string()
  .trim()
  .transform(fromKhmerNumber)
  .pipe(z.string().regex(/^\d{1,12}(\.\d{1,4})?$/));

export const saveReadingsSchema = z.strictObject({
  period: billingPeriodSchema,
  readings: z
    .array(
      z.strictObject({
        contractId: idSchema,
        utility: z.enum(utilities),
        value: readingValue,
        // The meter has no earlier reading and starts from zero.
        newMeter: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(500),
});
export type SaveReadingsInput = z.infer<typeof saveReadingsSchema>;

export const replaceMeterSchema = z.strictObject({
  date: dateSchema,
  finalValue: readingValue,
  startValue: readingValue,
  serial: z.string().trim().max(64).default(""),
});
export type ReplaceMeterInput = z.infer<typeof replaceMeterSchema>;
