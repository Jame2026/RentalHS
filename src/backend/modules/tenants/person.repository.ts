import type { Prisma, PrismaClient, Tenant } from "@prisma/client";
import {
  maxPhotoBytes,
  photoTypes,
  type TenantRegistrationInput,
} from "../../../shared/schemas/tenant-registration.schema.ts";
import type {
  TenantPerson,
  UnassignedTenant,
} from "../../../shared/types/tenant-profile.types.ts";
import { AppError } from "../../errors/app-error.ts";
import {
  readStoredFile,
  saveFile,
} from "../../integrations/storage/private-files.ts";
import { asDate, dayOf } from "../billing/billing.repository.ts";
import { inScope, type Db } from "../contracts/contract.common.ts";
import { detectType } from "../contracts/contract.documents.ts";

export const toPerson = (tenant: Tenant): TenantPerson => ({
  tenantId: tenant.id,
  name: tenant.name,
  nameKm: tenant.nameKm ?? "",
  language: tenant.language,
  phone: tenant.phone ?? "",
  email: tenant.email ?? "",
  gender: tenant.gender ?? "",
  birthDate: tenant.birthDate ? dayOf(tenant.birthDate) : "",
  birthYear: tenant.birthYear ?? null,
  ethnicity: tenant.ethnicity ?? "",
  occupation: tenant.occupation ?? "",
  nationalId: tenant.nationalId ?? "",
  homeAddress: tenant.homeAddress ?? "",
  emergency: {
    name: tenant.emergencyName ?? "",
    relationship: tenant.emergencyRelationship ?? "",
    phone: tenant.emergencyPhone ?? "",
  },
  hasPhoto: !!tenant.photoKey,
});

export const personColumns = (
  input: Pick<
    TenantRegistrationInput,
    | "name"
    | "nameKm"
    | "language"
    | "phone"
    | "email"
    | "gender"
    | "birthDate"
    | "birthYear"
    | "ethnicity"
    | "occupation"
    | "nationalId"
    | "homeAddress"
    | "emergency"
  >,
) => ({
  name: input.name,
  nameKm: input.nameKm === undefined ? undefined : input.nameKm || null,
  language: input.language,
  phone: input.phone || null,
  email: input.email || null,
  gender: input.gender || null,
  birthDate: input.birthDate ? asDate(input.birthDate) : null,
  birthYear: input.birthYear === undefined ? undefined : input.birthYear,
  ethnicity:
    input.ethnicity === undefined ? undefined : input.ethnicity || null,
  occupation:
    input.occupation === undefined ? undefined : input.occupation || null,
  nationalId:
    input.nationalId === undefined ? undefined : input.nationalId || null,
  homeAddress:
    input.homeAddress === undefined ? undefined : input.homeAddress || null,
  emergencyName: input.emergency.name || null,
  emergencyRelationship: input.emergency.relationship || null,
  emergencyPhone: input.emergency.phone || null,
});

// Saves a photo after checking its real type and size. The caller deletes it
// when the record is not saved.
export async function storePhoto(bytes: Uint8Array) {
  const type = detectType(bytes)?.type;
  if (!type || !photoTypes.includes(type) || bytes.length > maxPhotoBytes)
    throw new AppError("INVALID_INPUT");
  return { photoKey: await saveFile("photos", bytes), photoType: type };
}

// Never on a contract, so not reachable through a room.
const unassigned = (propertyIds: readonly string[]) =>
  ({
    propertyId: { in: [...propertyIds] },
    contracts: { none: {} },
  }) satisfies Prisma.TenantWhereInput;

export async function unassignedTenants(
  db: PrismaClient,
  propertyIds: readonly string[],
): Promise<UnassignedTenant[]> {
  const rows = await db.tenant.findMany({
    where: unassigned(propertyIds),
    select: {
      id: true,
      name: true,
      nameKm: true,
      phone: true,
      photoKey: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  return rows.map(({ id, name, nameKm, phone, photoKey }) => ({
    tenantId: id,
    name,
    nameKm: nameKm ?? "",
    phone: phone ?? "",
    hasPhoto: !!photoKey,
  }));
}

export async function findUnassigned(
  db: Db,
  propertyIds: readonly string[],
  id: string,
) {
  return db.tenant.findFirst({ where: { id, ...unassigned(propertyIds) } });
}

export async function openPhoto(
  db: PrismaClient,
  propertyIds: readonly string[],
  tenantId: string,
) {
  const tenant = await db.tenant.findFirst({
    where: {
      id: tenantId,
      OR: [
        unassigned(propertyIds),
        { contracts: { some: { contract: inScope(propertyIds) } } },
      ],
    },
    select: { photoKey: true, photoType: true },
  });
  if (!tenant?.photoKey || !tenant.photoType) throw new AppError("NOT_FOUND");
  return {
    bytes: await readStoredFile(tenant.photoKey),
    type: tenant.photoType,
  };
}
