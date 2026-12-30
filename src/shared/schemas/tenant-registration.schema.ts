import { z } from "zod";
import { currencies } from "../constants/currencies.ts";
import { localDate } from "../utils/date.ts";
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
// Kept as text so the leading zero survives.
export const phone = digits.pipe(z.string().regex(/^\+?\d[\d -]{6,18}\d$/));

export const genders = ["male", "female", "other"] as const;
export const maxPhotoBytes = 2 * 1024 * 1024;
export const photoTypes = ["image/jpeg", "image/png"];

// Details of the person, the same when registering and when editing.
export const documentLanguages = ["both", "km", "en"] as const;
export const personFields = {
  name: tenantName,
  // The name in Khmer. "name" is the English one.
  // Left out, the saved values stay.
  nameKm: z.string().trim().max(80).optional(),
  // Language of the tenant's invoices.
  language: z.enum(documentLanguages).optional(),
  phone: optional(phone),
  email: optional(z.email().max(254)),
  gender: z.union([z.literal(""), z.enum(genders)]),
  birthDate: optional(dateSchema.refine((value) => value <= localDate())),
  birthYear: z.number().int().min(1900).max(2100).nullable().optional(),
  ethnicity: z.string().trim().max(80).optional(),
  occupation: z.string().trim().max(120).optional(),
  nationalId: z.string().trim().max(60).optional(),
  homeAddress: z.string().trim().max(300).optional(),
  // All empty, or a name and a phone number.
  emergency: z
    .strictObject({
      name: z.string().trim().max(80),
      relationship: z.string().trim().max(40),
      phone: optional(phone),
    })
    .superRefine((value, context) => {
      if (!value.name && !value.relationship && !value.phone) return;
      for (const key of ["name", "phone"] as const)
        if (!value[key])
          context.addIssue({
            code: "custom",
            path: [key],
            message: "Required",
          });
    }),
};

const reading = z.strictObject({
  serial: z.string().trim().max(64),
  value: optional(digits.pipe(z.string().regex(/^\d{1,12}(\.\d{1,4})?$/))),
});

export const contractFeeKinds = [
  "other",
  "water",
  "trash",
  "internet",
  "maintenance",
] as const;
export const maxFees = 10;
export const vehicles = digits
  .pipe(z.string().regex(/^(1?\d|20)?$/))
  .default("");

// The person and, when a room is chosen, everything recorded at move-in: the
// contract, the opening meter readings, the recurring fees and money received.
export const tenantRegistrationSchema = z
  .strictObject({
    requestKey: z.uuid(),
    ...personFields,
    phone,
    // A tenant saved earlier without a room, or empty for a new one.
    tenantId: optional(idSchema),
    // Empty to assign a room later. Then only the person is saved, in
    // propertyId, or in the user's only property when that is empty.
    roomId: optional(idSchema),
    propertyId: optional(idSchema),
    startDate: dateSchema,
    endDate: optional(dateSchema),
    rent: optional(amount),
    currency: z.enum(currencies),
    electricity: reading,
    water: reading,
    fees: z
      .array(
        z.strictObject({
          // Water, internet and maintenance name themselves on invoices.
          kind: z.enum(contractFeeKinds).default("other"),
          description: z.string().trim().max(80),
          amount,
        }),
      )
      .max(maxFees),
    // Parked vehicles, charged at the property's parking fees.
    motorbikes: vehicles,
    cars: vehicles,
    deposit: optional(amount),
    advance: optional(amount),
    method: z.enum(ledgerPaymentMethods),
    reference: z.string().trim().max(64),
  })
  .superRefine((value, context) => {
    const reject = (path: (string | number)[], message: string) =>
      context.addIssue({ code: "custom", path, message });
    if (!value.roomId) {
      const extra =
        value.fees.length ||
        value.deposit ||
        value.advance ||
        /[1-9]/.test(value.motorbikes + value.cars) ||
        value.electricity.value ||
        value.water.value;
      if (extra) reject(["roomId"], "Choose a room for these details");
      return;
    }
    if (!value.rent) reject(["rent"], "Rent is required");
    if (value.endDate && value.endDate < value.startDate)
      reject(["endDate"], "End date precedes start date");
    const kinds = value.fees.map((fee) => fee.kind);
    value.fees.forEach((fee, index) => {
      if (fee.kind === "other") {
        if (!fee.description)
          reject(["fees", index, "description"], "Charge name is required");
      } else if (kinds.indexOf(fee.kind) !== index)
        reject(["fees", index, "kind"], "Charge is listed twice");
    });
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
