import { z } from "zod";
import { currencies } from "../constants/currencies.ts";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { dateSchema, idSchema } from "../utils/validation.ts";
import { ledgerPaymentMethods } from "./tenant-ledger.schema.ts";
import { tenantName } from "./tenant.schema.ts";

// Decimal strings, so no float touches money or readings. Khmer digits are
// accepted. Optional values are empty strings, as a form submits them.
const digits = z.string().trim().transform(fromKhmerNumber);
const amount = digits.pipe(
  z
    .string()
    .regex(/^\d{1,9}(\.\d{1,2})?$/)
    .refine((value) => /[1-9]/.test(value)),
);
const optional = <T extends z.ZodType<string, string>>(schema: T) =>
  z.union([z.literal(""), schema]);
const reading = z.strictObject({
  serial: z.string().trim().max(64),
  value: optional(digits.pipe(z.string().regex(/^\d{1,12}(\.\d{1,4})?$/))),
});

export const maxFees = 10;

// Everything recorded when a tenant moves in: the person, the contract, the
// opening meter readings, the recurring fees and the money received.
export const tenantRegistrationSchema = z
  .strictObject({
    requestKey: z.uuid(),
    name: tenantName,
    // Kept as text so the leading zero survives.
    phone: optional(digits.pipe(z.string().regex(/^\+?\d[\d -]{6,18}\d$/))),
    email: optional(z.email().max(254)),
    roomId: idSchema,
    startDate: dateSchema,
    endDate: optional(dateSchema),
    rent: amount,
    currency: z.enum(currencies),
    electricity: reading,
    water: reading,
    fees: z
      .array(
        z.strictObject({
          description: z.string().trim().min(1).max(80),
          amount,
        }),
      )
      .max(maxFees),
    deposit: optional(amount),
    advance: optional(amount),
    method: z.enum(ledgerPaymentMethods),
    reference: z.string().trim().max(64),
  })
  .superRefine((value, context) => {
    const reject = (path: (string | number)[], message: string) =>
      context.addIssue({ code: "custom", path, message });
    if (value.endDate && value.endDate < value.startDate)
      reject(["endDate"], "End date precedes start date");
    if (value.currency !== "KHR") return;
    const whole = "Riel amounts are whole numbers";
    for (const key of ["rent", "deposit", "advance"] as const)
      if (value[key].includes(".")) reject([key], whole);
    value.fees.forEach((fee, index) => {
      if (fee.amount.includes(".")) reject(["fees", index, "amount"], whole);
    });
  });
export type TenantRegistrationInput = z.infer<typeof tenantRegistrationSchema>;
export type TenantRegistrationForm = z.input<typeof tenantRegistrationSchema>;
