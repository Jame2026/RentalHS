import { z } from "zod";

// "YYYY-MM" between 2000 and 2099.
export const billingPeriodSchema = z
  .string()
  .regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "invalidPeriod");

const id = z.string().min(1).max(64);

export const billingQuerySchema = z.object({
  period: billingPeriodSchema,
  propertyId: id.optional(),
});

export const billingPreviewSchema = z.object({
  period: billingPeriodSchema,
  propertyId: id.optional(),
  contractIds: z.array(id).min(1).max(500),
});

// The client sends the total it previewed for each contract. The server
// recalculates inside the transaction and skips any contract whose amount moved.
export const billingGenerateSchema = z.object({
  period: billingPeriodSchema,
  propertyId: id.optional(),
  contracts: z
    .array(z.object({ id, expectedTotalMinor: z.string().regex(/^\d{1,15}$/) }))
    .min(1)
    .max(500)
    .refine(
      (rows) => new Set(rows.map((row) => row.id)).size === rows.length,
      "duplicateContract",
    ),
});

export const overduePreviewSchema = z.object({ propertyId: id.optional() });
export const overdueApplySchema = z.object({
  propertyId: id.optional(),
  invoiceIds: z.array(id).min(1).max(500),
});

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const automationSchema = z.object({
  enabled: z.boolean(),
  // Day 1–28 exists in every month.
  day: z.number().int().min(1).max(28),
  time,
});

// Approved late-fee rule kept in settings under "billing.penalty". Amounts are
// minor units in the rule currency; percent is in basis points (250 = 2.5%).
export const penaltyRuleSchema = z.object({
  method: z.enum(["fixed", "percent", "daily"]),
  amount: z.number().int().positive(),
  currency: z.enum(["USD", "KHR"]),
  graceDays: z.number().int().min(0).max(90),
  maxMinor: z.number().int().positive().optional(),
  approvedAt: z.string().min(1),
});

// Billing policy under "billing.policy". Defaults keep every optional
// behaviour off until the owner approves it.
export const billingPolicySchema = z.object({
  proration: z.enum(["full", "daily"]).default("full"),
  applyAdvance: z.boolean().default(false),
  dueDays: z.number().int().min(0).max(60).default(7),
});

export type BillingQuery = z.infer<typeof billingQuerySchema>;
export type BillingGenerate = z.infer<typeof billingGenerateSchema>;
export type AutomationSettings = z.infer<typeof automationSchema>;
export type PenaltyRule = z.infer<typeof penaltyRuleSchema>;
export type BillingPolicy = z.infer<typeof billingPolicySchema>;
