import { z } from "zod";
import { currencies } from "../constants/currencies.ts";
import { idSchema } from "../utils/validation.ts";

export const ledgerPageSizes = [10, 25, 50, 100] as const;
export const ledgerPaymentMethods = [
  "cash",
  "aba",
  "acleda",
  "wing",
  "khqr",
  "bank",
  "other",
] as const;

const day = z.iso.date();

// Dates are Phnom Penh calendar days and both ends are inclusive. Either end
// may be left open.
export const ledgerFilterSchema = z
  .strictObject({
    from: day.optional(),
    to: day.optional(),
    currency: z.enum(currencies).optional(),
    propertyId: idSchema.optional(),
    contractId: idSchema.optional(),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: "from must not be after to",
    path: ["from"],
  });
export type LedgerFilter = z.infer<typeof ledgerFilterSchema>;

export const ledgerQuerySchema = z
  .strictObject({
    from: day.optional(),
    to: day.optional(),
    currency: z.enum(currencies).optional(),
    propertyId: idSchema.optional(),
    contractId: idSchema.optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce
      .number()
      .int()
      .refine((size) => (ledgerPageSizes as readonly number[]).includes(size))
      .default(25),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: "from must not be after to",
    path: ["from"],
  });
export type LedgerQuery = z.infer<typeof ledgerQuerySchema>;

// Amounts arrive as decimal strings so no float touches money. KHR has no
// minor unit; USD allows cents.
export const recordPaymentSchema = z
  .strictObject({
    tenantId: idSchema,
    amount: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
    currency: z.enum(currencies),
    method: z.enum(ledgerPaymentMethods),
    date: day,
    reference: z.string().trim().max(64).optional(),
    notes: z.string().trim().max(500).optional(),
    invoiceIds: z.array(idSchema).max(50).optional(),
    requestKey: z.uuid(),
  })
  .refine((value) => !/^0+(\.0+)?$/.test(value.amount), {
    message: "amount must be positive",
    path: ["amount"],
  })
  .refine((value) => value.currency !== "KHR" || !value.amount.includes("."), {
    message: "riel amounts are whole numbers",
    path: ["amount"],
  });
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
