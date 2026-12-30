import { z } from "zod";
import { genders } from "./tenant-registration.schema.ts";

export const agreementClauseSchema = z.strictObject({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().max(200),
  text: z.string().max(10_000),
  enabled: z.boolean(),
});

export const agreementLandlordSchema = z.strictObject({
  name: z.string().trim().max(120).default(""),
  sex: z.union([z.literal(""), z.enum(genders)]).default(""),
  year: z.number().int().min(1900).max(2100).nullable().default(null),
  id: z.string().trim().max(60).default(""),
  phone: z.string().trim().max(40).default(""),
  address: z.string().trim().max(300).default(""),
});

export const agreementRulesSchema = z.strictObject({
  dueDay: z.number().int().min(1).max(28).default(5),
  lateFeePerDay: z.number().min(0).max(1_000_000).default(2),
  cutoffDay: z.number().int().min(1).max(28).default(15),
  defaultMinStayMonths: z.number().int().min(1).max(120).default(6),
});

export const agreementSnapshotSchema = z.strictObject({
  landlord: agreementLandlordSchema,
  rules: agreementRulesSchema,
  openingParagraph: z.string().max(10_000).default(""),
  clauses: z.array(agreementClauseSchema).max(50).default([]),
  signatureLine: z.string().max(2_000).default(""),
  customValues: z.record(z.string(), z.string()).optional(),
  frozenValues: z.record(z.string(), z.string()).optional(),
});

export const agreementDraftInputSchema = agreementSnapshotSchema;
export type AgreementDraftInput = z.infer<typeof agreementDraftInputSchema>;

export const createContractAgreementSchema = z.strictObject({
  minStayMonths: z.number().int().min(1).max(120).optional(),
});
export type CreateContractAgreementInput = z.infer<
  typeof createContractAgreementSchema
>;

export const updateContractAgreementSchema = z.strictObject({
  minStayMonths: z.number().int().min(1).max(120).optional(),
  printedAt: z.iso.datetime().nullable().optional(),
  signedAt: z.iso.datetime().nullable().optional(),
  customValues: z.record(z.string(), z.string()).optional(),
});
export type UpdateContractAgreementInput = z.infer<
  typeof updateContractAgreementSchema
>;

export const updateAgreementTenantSchema = z.strictObject({
  sex: z.union([z.literal(""), z.enum(genders)]).optional(),
  year: z.number().int().min(1900).max(2100).nullable().optional(),
  ethnicity: z.string().trim().max(80).optional(),
  occupation: z.string().trim().max(120).optional(),
  nationalId: z.string().trim().max(60).optional(),
  homeAddress: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(40).optional(),
});
export type UpdateAgreementTenantInput = z.infer<
  typeof updateAgreementTenantSchema
>;
