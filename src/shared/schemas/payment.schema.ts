import { z } from "zod";
import { currencies } from "../constants/currencies.ts";
import { PaymentStatus } from "../enums/payment-status.ts";
import type { Money } from "../types/currency.types.ts";
import { dateSchema, idSchema, paginationSchema } from "../utils/validation.ts";

// Legacy exports kept for existing validators and components
export const moneySchema = z.strictObject({
  currency: z.enum(currencies),
  amount: z.number().positive(),
}) satisfies z.ZodType<Money>;
export const paymentSchema = moneySchema.extend({
  invoiceId: idSchema,
  status: z.enum(PaymentStatus),
});
export const paymentMethods = ["cash", "bank", "khqr"] as const;
export const paymentEntrySchema = z.strictObject({
  invoiceNumber: z.string().trim().min(1).max(32),
  amount: z.number().positive().max(1_000_000_000),
  currency: z.enum(currencies),
  method: z.enum(paymentMethods),
  date: z.iso.date(),
});
export type PaymentEntry = z.infer<typeof paymentEntrySchema>;

export const paymentInputMethods = ["cash", "bank", "khqr"] as const;
export type PaymentInputMethod = (typeof paymentInputMethods)[number];

export const paymentFilterMethods = [
  "cash",
  "bank",
  "khqr",
  "mixed",
] as const;
export type PaymentFilterMethod = (typeof paymentFilterMethods)[number];

export const paymentUseTypes = [
  "invoice",
  "security_deposit",
  "advance_payment",
] as const;
export type PaymentUseType = (typeof paymentUseTypes)[number];

export const paymentFilterStatuses = ["paid", "voided"] as const;
export type PaymentFilterStatus = (typeof paymentFilterStatuses)[number];

const usdAmountSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid USD amount (up to 2 decimals)");

const khrAmountSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Enter a whole-number KHR amount");

export const paymentMethodLineSchema = z
  .discriminatedUnion("currency", [
    z.object({
      method: z.enum(paymentInputMethods),
      currency: z.literal("USD"),
      amount: usdAmountSchema,
      referenceNo: z.string().trim().max(120).optional(),
    }),
    z.object({
      method: z.literal("cash"),
      currency: z.literal("KHR"),
      amount: khrAmountSchema,
      referenceNo: z.string().trim().max(120).optional(),
    }),
  ])
  .superRefine((line, ctx) => {
    if (
      (line.method === "bank" || line.method === "khqr") &&
      !line.referenceNo?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["referenceNo"],
        message: "Reference number is required for Bank transfer and KHQR",
      });
    }
  });

export const paymentAllocationLineSchema = z.object({
  useType: z.enum(["invoice", "security_deposit"]),
  targetId: z.string().trim().min(1),
  amountUsd: usdAmountSchema,
  expectedBalanceUsd: usdAmountSchema.optional(),
});

export const recordPaymentSchema = z.object({
  requestKey: z.string().trim().min(8).max(128),
  tenantId: z.string().trim().min(1),
  contractId: z.string().trim().min(1).optional(),
  paidDate: dateSchema.optional(),
  note: z.string().trim().max(1000).optional(),
  methods: z.array(paymentMethodLineSchema).min(1).max(10),
  allocations: z.array(paymentAllocationLineSchema).max(50).default([]),
});

export type RecordPaymentPayload = z.infer<typeof recordPaymentSchema>;
export type PaymentMethodLineInput = z.infer<typeof paymentMethodLineSchema>;
export type PaymentAllocationLineInput = z.infer<
  typeof paymentAllocationLineSchema
>;

export const voidPaymentSchema = z.object({
  reason: z.string().trim().min(2).max(500),
});
export type VoidPaymentPayload = z.infer<typeof voidPaymentSchema>;

export const paymentListQuerySchema = paginationSchema
  .pick({ page: true })
  .extend({
    q: z.string().trim().max(200).optional(),
    method: z.enum(paymentFilterMethods).optional(),
    use: z.enum(paymentUseTypes).optional(),
    status: z.enum(paymentFilterStatuses).optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    propertyId: z.string().trim().max(128).optional(),
  });
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;
