import { z } from "zod";
import { currencies } from "../constants/currencies.ts";
import { PaymentStatus } from "../enums/payment-status.ts";
import { idSchema } from "../utils/validation.ts";
import type { Money } from "../types/currency.types.ts";

export const moneySchema = z.strictObject({
  currency: z.enum(currencies),
  amount: z.number().positive(),
}) satisfies z.ZodType<Money>;
export const paymentSchema = moneySchema.extend({
  invoiceId: idSchema,
  status: z.enum(PaymentStatus),
});
export type PaymentInput = z.infer<typeof paymentSchema>;

// Manual payment entry from the dashboard. Saving arrives with G14.
export const paymentMethods = ["cash", "bank", "khqr"] as const;
export const paymentEntrySchema = z.strictObject({
  invoiceNumber: z.string().trim().min(1).max(32),
  amount: z.number().positive().max(1_000_000_000),
  currency: z.enum(currencies),
  method: z.enum(paymentMethods),
  date: z.iso.date(),
});
export type PaymentEntry = z.infer<typeof paymentEntrySchema>;
