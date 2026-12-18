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
