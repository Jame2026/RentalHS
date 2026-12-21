import { z } from "zod";
import { depositStatuses } from "../types/deposit.types.ts";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { dateSchema, idSchema } from "../utils/validation.ts";
import {
  ledgerPageSizes,
  ledgerPaymentMethods,
} from "./tenant-ledger.schema.ts";

// Decimal strings, so no float touches money. The currency comes from the
// contract, and the service rejects decimals for riel.
const amount = z
  .string()
  .trim()
  .transform(fromKhmerNumber)
  .pipe(
    z
      .string()
      .regex(/^\d{1,12}(\.\d{1,2})?$/)
      .refine((value) => /[1-9]/.test(value)),
  );
const method = z.enum(ledgerPaymentMethods);
const reference = z.string().trim().max(64).optional();
const reason = z.string().trim().min(1).max(500);
const requestKey = z.uuid();

export const depositQuerySchema = z.strictObject({
  q: z.string().trim().max(80).optional(),
  status: z.enum(depositStatuses).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce
    .number()
    .int()
    .refine((size) => (ledgerPageSizes as readonly number[]).includes(size))
    .default(10),
});
export type DepositQuery = z.infer<typeof depositQuerySchema>;

export const recordDepositSchema = z.strictObject({
  contractId: idSchema,
  amount,
  date: dateSchema,
  method,
  reference,
  notes: z.string().trim().max(500).optional(),
  requestKey,
});
export type RecordDepositInput = z.infer<typeof recordDepositSchema>;

export const applyDepositSchema = z.strictObject({
  invoiceId: idSchema,
  amount,
  date: dateSchema,
  requestKey,
});
export const refundDepositSchema = z.strictObject({
  amount,
  date: dateSchema,
  method,
  reference,
  requestKey,
});
export const forfeitDepositSchema = z.strictObject({
  amount,
  date: dateSchema,
  reason,
  requestKey,
});
// Voiding a deposit and reversing a transaction both take the full amount.
export const depositReasonSchema = z.strictObject({ reason, requestKey });
export type DepositReasonInput = z.infer<typeof depositReasonSchema>;

export type DepositSettlement =
  | ({ type: "applied" } & z.infer<typeof applyDepositSchema>)
  | ({ type: "refunded" } & z.infer<typeof refundDepositSchema>)
  | ({ type: "forfeited" } & z.infer<typeof forfeitDepositSchema>)
  | ({ type: "voided" } & DepositReasonInput);
