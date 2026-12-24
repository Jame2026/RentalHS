import { z } from "zod";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { dateSchema } from "../utils/validation.ts";

// Riel for one US dollar. The range catches a missing or extra digit.
export const minRate = 1000;
export const maxRate = 10000;
export const exchangeRateSchema = z.strictObject({
  rate: z
    .string()
    .trim()
    .transform((value) => fromKhmerNumber(value).replaceAll(",", ""))
    .pipe(z.string().regex(/^\d{4,5}(\.\d{1,2})?$/))
    .refine((value) => Number(value) >= minRate && Number(value) <= maxRate),
  effectiveDate: dateSchema,
});
export type ExchangeRateChange = z.infer<typeof exchangeRateSchema>;

export type ExchangeRateView = {
  // The rate in force today, or null when none is set.
  current: { rate: string; date: string } | null;
  // The business's own rates, newest first.
  history: { rate: string; date: string }[];
  sample: boolean;
};
