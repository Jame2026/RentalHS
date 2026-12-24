import { z } from "zod";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { dateSchema, idSchema } from "../utils/validation.ts";
import { phone } from "./tenant-registration.schema.ts";
import { ledgerPaymentMethods } from "./tenant-ledger.schema.ts";

// Money and readings are decimal strings, so no float touches them. Khmer
// digits are accepted.
const digits = z.string().trim().transform(fromKhmerNumber);
const money = digits.pipe(z.string().regex(/^\d{1,9}(\.\d{1,2})?$/));
const reading = digits.pipe(z.string().regex(/^\d{1,12}(\.\d{1,4})?$/));
const method = z.enum(ledgerPaymentMethods);

export const assignmentActions = ["move_in", "transfer", "move_out"] as const;
export type AssignmentAction = (typeof assignmentActions)[number];
export const endingSoonDays = 60;

export const moveInSchema = z
  .strictObject({
    requestKey: z.uuid(),
    roomId: idSchema,
    // A tenant waiting for a room, or empty for a new one.
    tenantId: z.union([z.literal(""), idSchema]),
    name: z.string().trim().max(80),
    nameKm: z.string().trim().max(80),
    phone: z.union([z.literal(""), phone]),
    startDate: dateSchema,
    months: z.number().int().min(1).max(60),
    people: z.number().int().min(1).max(50),
    rent: money.refine((value) => /[1-9]/.test(value)),
    deposit: z.union([z.literal(""), money]),
    advance: z.union([z.literal(""), money]),
    method,
    // Empty only when the room is not charged by meter.
    electricity: z.union([z.literal(""), reading]),
    water: z.union([z.literal(""), reading]),
  })
  .superRefine((value, context) => {
    if (value.tenantId) return;
    for (const key of ["name", "phone"] as const)
      if (!value[key])
        context.addIssue({ code: "custom", path: [key], message: "Required" });
  });
export type MoveInInput = z.infer<typeof moveInSchema>;

const transfer = {
  roomId: idSchema,
  date: dateSchema,
  // Final readings of the room the tenant leaves.
  readings: z
    .array(z.strictObject({ meterId: idSchema, value: reading }))
    .max(20),
  // First readings of the new room.
  electricity: z.union([z.literal(""), reading]),
  water: z.union([z.literal(""), reading]),
  method,
};
export const transferPreviewSchema = z.strictObject(transfer);
export type TransferInput = z.infer<typeof transferPreviewSchema>;
export const transferSchema = z.strictObject({
  ...transfer,
  // The amounts the user confirmed. Anything else means something changed.
  expected: z.strictObject({
    invoiceMinor: z.string().regex(/^\d{1,18}$/),
    depositMinor: z.string().regex(/^-?\d{1,18}$/),
  }),
  requestKey: z.uuid(),
});
export type ConfirmTransferInput = z.infer<typeof transferSchema>;

export const assignmentQuerySchema = z.strictObject({
  propertyId: idSchema.optional(),
});
export const assignmentHistorySchema = z.strictObject({
  propertyId: idSchema.optional(),
  action: z.enum(assignmentActions).optional(),
  q: z.string().trim().max(80).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});
export type AssignmentHistoryQuery = z.infer<typeof assignmentHistorySchema>;
