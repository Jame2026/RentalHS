import type { genders } from "../schemas/tenant-registration.schema.ts";

export type AgreementGender = (typeof genders)[number];

export const agreementTemplateStatuses = ["draft", "published"] as const;
export type AgreementTemplateStatus =
  (typeof agreementTemplateStatuses)[number];

export const agreementStatuses = [
  "details_missing",
  "ready_to_print",
  "waiting_for_thumbprints",
  "signed",
] as const;
export type AgreementStatus = (typeof agreementStatuses)[number];

export const agreementFieldKeys = [
  "rent",
  "deposit",
  "start_date",
  "min_stay",
  "due_day",
  "late_fee",
  "cutoff_day",
  "electricity_rate",
  "water_rate",
  "room",
  "property_address",
  "tenant_name",
  "tenant_sex",
  "tenant_year",
  "tenant_ethnicity",
  "tenant_job",
  "tenant_id",
  "tenant_address",
  "tenant_phone",
  "a_name",
  "a_sex",
  "a_year",
  "a_id",
  "a_address",
  "a_phone",
  "sign_date",
] as const;
export type AgreementFieldKey = (typeof agreementFieldKeys)[number];

export type AgreementPart =
  | { type: "text"; value: string }
  | { type: "field"; key: AgreementFieldKey; value: string; empty: boolean };

export type AgreementClause = {
  id: string;
  title: string;
  text: string;
  enabled: boolean;
};

export type AgreementLandlord = {
  name: string;
  sex: AgreementGender | "";
  year: number | null;
  id: string;
  phone: string;
  address: string;
};

export type AgreementRules = {
  dueDay: number;
  lateFeePerDay: number;
  cutoffDay: number;
  defaultMinStayMonths: number;
};

export type AgreementSnapshot = {
  landlord: AgreementLandlord;
  rules: AgreementRules;
  openingParagraph: string;
  clauses: AgreementClause[];
  signatureLine: string;
  // User-entered overrides for clause placeholders on this specific contract.
  customValues?: Partial<Record<AgreementFieldKey, string>>;
  // Frozen once signed so later edits to the tenant profile never alter it.
  frozenValues?: Partial<Record<AgreementFieldKey, string>>;
};

export type AgreementTenantProfile = {
  id: string;
  name: string;
  nameKm: string;
  sex: AgreementGender | "";
  year: number | null;
  birthDate: string;
  ethnicity: string;
  occupation: string;
  nationalId: string;
  homeAddress: string;
  phone: string;
};

export type AgreementTemplateView = AgreementSnapshot & {
  id: string;
  organizationId: string;
  status: AgreementTemplateStatus;
  version: number | null;
  publishedAt: string | null;
  updatedAt: string;
};

export type ContractAgreementView = {
  id: string;
  contractId: string;
  templateId: string | null;
  templateVersion: number;
  latestTemplateVersion: number | null;
  snapshot: AgreementSnapshot;
  minStayMonths: number;
  printedAt: string | null;
  signedAt: string | null;
  signedFilePaths: string[];
  status: AgreementStatus;
  missingFields: AgreementFieldKey[];
  // Live contract/tenant data used by the Agreement tab editor & preview.
  rent: string;
  deposit: string;
  startDate: string;
  endDate: string | null;
  room: string;
  propertyAddress: string;
  electricityRate: string;
  waterRate: string;
  tenant: AgreementTenantProfile | null;
  updatedAt: string;
};
