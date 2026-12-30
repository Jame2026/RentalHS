import { z } from "zod";
import { ContractStatus } from "../enums/contract-status.ts";
import { agreementStatuses } from "../types/agreement.types.ts";
import { contractStates, termAmounts } from "../types/contract.types.ts";
import { settlementModes } from "../utils/deposit-split.ts";
import { fromKhmerNumber } from "../utils/khmer-number.ts";
import { dateSchema, idSchema } from "../utils/validation.ts";
import { vehicles } from "./tenant-registration.schema.ts";
import { billingPeriodSchema } from "./billing.schema.ts";
import {
  ledgerPageSizes,
  ledgerPaymentMethods,
} from "./tenant-ledger.schema.ts";

// Money and rates are decimal strings, so no float touches them. Khmer digits
// are accepted. The service rejects riel decimals.
const digits = z.string().trim().transform(fromKhmerNumber);
const money = digits.pipe(z.string().regex(/^\d{1,9}(\.\d{1,2})?$/));
const positive = digits.pipe(
  z
    .string()
    .regex(/^\d{1,9}(\.\d{1,2})?$/)
    .refine((value) => /[1-9]/.test(value)),
);
const rate = digits.pipe(z.string().regex(/^\d{1,9}(\.\d{1,6})?$/));
const reading = digits.pipe(z.string().regex(/^\d{1,12}(\.\d{1,4})?$/));
const optional = <T extends z.ZodType<string, string>>(schema: T) =>
  z.union([z.literal(""), schema]);
const method = z.enum(ledgerPaymentMethods);
const reference = z.string().trim().max(64);
const reason = z.string().trim().max(500);
const requestKey = z.uuid();

export const contractSchema = z
  .strictObject({
    roomId: idSchema,
    tenantId: idSchema,
    startDate: dateSchema,
    endDate: dateSchema.optional(),
    status: z.enum(ContractStatus),
  })
  .refine((value) => !value.endDate || value.endDate >= value.startDate, {
    path: ["endDate"],
    message: "End date precedes start date",
  });
export type ContractInput = z.infer<typeof contractSchema>;

export const maxDocumentBytes = 10 * 1024 * 1024;
export const documentTypes = ["application/pdf", "image/jpeg", "image/png"];

export const contractQuerySchema = z.strictObject({
  q: z.string().trim().max(80).optional(),
  state: z.enum(contractStates).optional(),
  agreement: z.enum(agreementStatuses).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce
    .number()
    .int()
    .refine((size) => (ledgerPageSizes as readonly number[]).includes(size))
    .default(10),
});
export type ContractQuery = z.infer<typeof contractQuerySchema>;

// An empty fee, rate or due day uses the property's. A fee of 0 is no fee. A
// fixed water fee of 0 leaves water to the rate.
const terms = {
  endDate: optional(dateSchema),
  rent: positive,
  waterFee: money,
  internetFee: optional(money),
  maintenanceFee: optional(money),
  trashFee: optional(money).default(""),
  motorbikes: vehicles,
  cars: vehicles,
  electricityRate: optional(rate),
  waterRate: optional(rate),
  dueDay: optional(digits.pipe(z.string().regex(/^([1-9]|1\d|2[0-8])$/))),
  // Currency of each fee and rate. One left out is in the contract currency.
  currencies: z
    .partialRecord(z.enum(termAmounts), z.enum(["USD", "KHR"]))
    .default({}),
};
export const contractTermsSchema = z.strictObject({
  ...terms,
  version: z.string().min(1).max(40),
});
export type ContractTermsInput = z.infer<typeof contractTermsSchema>;

export const renewContractSchema = z
  .strictObject({ ...terms, startDate: dateSchema, requestKey })
  .refine((value) => !value.endDate || value.endDate >= value.startDate, {
    path: ["endDate"],
    message: "End date precedes start date",
  });
export type RenewContractInput = z.infer<typeof renewContractSchema>;

export const capacitySchema = z.strictObject({
  capacity: z.number().int().min(1).max(50).nullable(),
});

const occupant = {
  name: z.string().trim().min(1).max(80),
  relationship: z.string().trim().min(1).max(40),
  contact: z.string().trim().max(40),
  email: optional(z.email().max(254)),
  birthDate: optional(dateSchema),
  // Empty keeps the saved number, which the browser never receives.
  idNumber: z.string().trim().max(40),
  stayFrom: dateSchema,
};
export const addOccupantSchema = z.strictObject({ ...occupant, requestKey });
export const editOccupantSchema = z.strictObject(occupant);
export type OccupantInput = z.infer<typeof editOccupantSchema>;
export const moveOutSchema = z.strictObject({ date: dateSchema });

export const contractInvoiceSchema = z.strictObject({
  period: billingPeriodSchema,
  expectedTotalMinor: z.string().regex(/^\d{1,15}$/),
});
export const contractPeriodSchema = z.strictObject({
  period: billingPeriodSchema,
});

const settlement = {
  mode: z.enum(settlementModes),
  // Used by a custom split only.
  applied: money,
  refunded: money,
  forfeited: money,
  method,
  reference,
  date: dateSchema,
  reason,
};
export const settlementSchema = z.strictObject(settlement);
export type SettlementInput = z.infer<typeof settlementSchema>;

const minor = z.string().regex(/^\d{1,18}$/);
export const settleContractDepositSchema = z.strictObject({
  ...settlement,
  // The amounts the user confirmed. Anything else means the balance moved.
  expected: z.strictObject({
    applied: minor,
    refunded: minor,
    forfeited: minor,
  }),
  requestKey,
});
export type SettleContractDepositInput = z.infer<
  typeof settleContractDepositSchema
>;

const checkout = {
  moveOutDate: dateSchema,
  readings: z
    .array(z.strictObject({ meterId: idSchema, value: reading }))
    .max(20),
  charges: z
    .array(
      z.strictObject({
        description: z.string().trim().min(1).max(80),
        amount: positive,
      }),
    )
    .max(20),
  // Null when the contract holds no deposit.
  settlement: settlementSchema.nullable(),
  // Condition of the room, and whether it can be rented again at once.
  notes: reason.optional(),
  roomAfter: z.enum(["available", "maintenance"]).optional(),
};
export const checkoutPreviewSchema = z.strictObject(checkout);
export type CheckoutInput = z.infer<typeof checkoutPreviewSchema>;
export const checkoutSchema = z.strictObject({
  ...checkout,
  expected: z.strictObject({
    invoiceMinor: minor,
    advanceMinor: minor,
    appliedMinor: minor,
    refundedMinor: minor,
    forfeitedMinor: minor,
    debtMinor: minor,
  }),
  requestKey,
});
export type ConfirmCheckoutInput = z.infer<typeof checkoutSchema>;

// The address the user confirmed must still be the tenant's.
export const emailAgreementSchema = z.strictObject({
  recipient: z.email().max(254),
  language: z.enum(["en", "km"]),
  requestKey,
});
export type EmailAgreementInput = z.infer<typeof emailAgreementSchema>;

const termsText = z.string().trim().min(1).max(20_000);
export const agreementTermsSchema = z.strictObject({
  en: termsText,
  km: termsText,
});
