import { z } from "zod";
import { currencies } from "../constants/currencies.ts";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { dateSchema } from "../utils/validation.ts";

// Money is recorded, never collected here: a bank or KHQR payment keeps only
// its reference number.
export const invoicePaymentMethods = ["cash", "bank", "khqr"] as const;

const part = z
  .strictObject({
    currency: z.enum(currencies),
    amount: z
      .string()
      .trim()
      .transform((value) => fromKhmerNumber(value).replaceAll(",", ""))
      .pipe(z.string().regex(/^\d{1,12}(\.\d{1,2})?$/))
      .refine((value) => /[1-9]/.test(value)),
    method: z.enum(invoicePaymentMethods),
    reference: z.string().trim().max(64).default(""),
  })
  .refine((value) => value.currency !== "KHR" || !value.amount.includes("."), {
    path: ["amount"],
    message: "Riel has no decimals",
  });

export const invoicePaymentSchema = z.strictObject({
  // At most one part in each currency.
  parts: z
    .array(part)
    .min(1)
    .max(2)
    .refine(
      (parts) =>
        new Set(parts.map((row) => row.currency)).size === parts.length,
    ),
  date: dateSchema,
  notes: z.string().trim().max(500).default(""),
  requestKey: z.uuid(),
});
export type InvoicePaymentInput = z.infer<typeof invoicePaymentSchema>;
export type InvoicePaymentForm = z.input<typeof invoicePaymentSchema>;

export const invoiceStates = [
  "unpaid",
  "partial",
  "overdue",
  "paid",
  "voided",
] as const;
export type InvoiceState = (typeof invoiceStates)[number];
export const invoiceQuerySchema = z.strictObject({
  period: z
    .string()
    .regex(/^20\d{2}-(0[1-9]|1[0-2])$/)
    .optional(),
  propertyId: z.string().min(1).max(64).optional(),
  number: z.string().max(64).optional(),
  q: z.string().trim().max(80).optional(),
  status: z.enum(invoiceStates).optional(),
});
export type InvoiceQuery = z.infer<typeof invoiceQuerySchema>;
