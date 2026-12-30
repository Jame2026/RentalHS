import type {
  documentLanguages,
  genders,
} from "../schemas/tenant-registration.schema.ts";

export type TenantPerson = {
  tenantId: string;
  name: string;
  nameKm: string;
  language: (typeof documentLanguages)[number];
  phone: string;
  email: string;
  gender: "" | (typeof genders)[number];
  birthDate: string;
  birthYear?: number | null;
  ethnicity?: string;
  occupation?: string;
  nationalId?: string;
  homeAddress?: string;
  emergency: { name: string; relationship: string; phone: string };
  hasPhoto: boolean;
};

// The tenant of a room.
export type TenantProfile = TenantPerson & {
  // Masked ID number, for users who manage contracts. Without it the birth
  // date is left empty.
  identity: { contractId: string; idMasked: string | null } | null;
  // Sent back with an edit, so nobody overwrites a newer change.
  version: string;
};

// A tenant saved without a room.
export type UnassignedTenant = Pick<
  TenantPerson,
  "tenantId" | "name" | "nameKm" | "phone" | "hasPhoto"
>;
