import type { AgreementTemplate, Prisma, PrismaClient } from "@prisma/client";
import {
  agreementRulesSchema,
  agreementSnapshotSchema,
} from "../../../shared/schemas/agreement.schema.ts";
import type {
  AgreementClause,
  AgreementFieldKey,
  AgreementSnapshot,
  AgreementTemplateView,
  ContractAgreementView,
} from "../../../shared/types/agreement.types.ts";
import { fullAddress } from "../../../shared/utils/address.ts";
import {
  buildAgreementFieldValues,
  calculateAgreementStatus,
  findMissingAgreementFields,
} from "../../../shared/utils/agreement-template.ts";
import { inScope } from "../contracts/contract.common.ts";
import { minorOf } from "../tenant-ledger/tenant-ledger.repository.ts";

type Db = PrismaClient | Prisma.TransactionClient;

const toClauses = (raw: Prisma.JsonValue): AgreementClause[] =>
  Array.isArray(raw) ? (raw as AgreementClause[]) : [];

export function templateToSnapshot(row: AgreementTemplate): AgreementSnapshot {
  return {
    landlord: {
      name: row.landlordName ?? "",
      sex: row.landlordSex ?? "",
      year: row.landlordYear ?? null,
      id: row.landlordId ?? "",
      phone: row.landlordPhone ?? "",
      address: row.landlordAddress ?? "",
    },
    rules: agreementRulesSchema.parse({
      dueDay: row.dueDay,
      lateFeePerDay: Number(row.lateFeePerDay),
      cutoffDay: row.cutoffDay,
      defaultMinStayMonths: row.defaultMinStayMonths,
    }),
    openingParagraph: row.openingParagraph,
    clauses: toClauses(row.clauses),
    signatureLine: row.signatureLine,
  };
}

export function toTemplateView(row: AgreementTemplate): AgreementTemplateView {
  return {
    ...templateToSnapshot(row),
    id: row.id,
    organizationId: row.organizationId,
    status: row.status,
    version: row.version,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function findDraftTemplate(db: Db, organizationId: string) {
  return db.agreementTemplate.findFirst({
    where: { organizationId, status: "draft" },
  });
}

export async function listPublishedTemplates(db: Db, organizationId: string) {
  return db.agreementTemplate.findMany({
    where: { organizationId, status: "published" },
    orderBy: { version: "desc" },
  });
}

export async function latestPublishedTemplate(db: Db, organizationId: string) {
  return db.agreementTemplate.findFirst({
    where: { organizationId, status: "published" },
    orderBy: { version: "desc" },
  });
}

export async function upsertDraftTemplate(
  db: Db,
  organizationId: string,
  userId: string,
  input: AgreementSnapshot,
) {
  const existing = await findDraftTemplate(db, organizationId);
  const data = {
    landlordName: input.landlord.name || null,
    landlordSex: input.landlord.sex || null,
    landlordYear: input.landlord.year,
    landlordId: input.landlord.id || null,
    landlordPhone: input.landlord.phone || null,
    landlordAddress: input.landlord.address || null,
    dueDay: input.rules.dueDay,
    lateFeePerDay: input.rules.lateFeePerDay,
    cutoffDay: input.rules.cutoffDay,
    defaultMinStayMonths: input.rules.defaultMinStayMonths,
    openingParagraph: input.openingParagraph,
    clauses: input.clauses as unknown as Prisma.InputJsonValue,
    signatureLine: input.signatureLine,
    updatedById: userId,
  };
  if (existing) {
    return db.agreementTemplate.update({
      where: { id: existing.id },
      data,
    });
  }
  return db.agreementTemplate.create({
    data: {
      organizationId,
      status: "draft",
      ...data,
    },
  });
}

export async function createPublishedVersion(
  db: Db,
  organizationId: string,
  userId: string,
  draft: AgreementTemplate,
) {
  const latest = await latestPublishedTemplate(db, organizationId);
  const nextVersion = (latest?.version ?? 0) + 1;
  return db.agreementTemplate.create({
    data: {
      organizationId,
      status: "published",
      version: nextVersion,
      landlordName: draft.landlordName,
      landlordSex: draft.landlordSex,
      landlordYear: draft.landlordYear,
      landlordId: draft.landlordId,
      landlordPhone: draft.landlordPhone,
      landlordAddress: draft.landlordAddress,
      dueDay: draft.dueDay,
      lateFeePerDay: draft.lateFeePerDay,
      cutoffDay: draft.cutoffDay,
      defaultMinStayMonths: draft.defaultMinStayMonths,
      openingParagraph: draft.openingParagraph,
      clauses: draft.clauses as Prisma.InputJsonValue,
      signatureLine: draft.signatureLine,
      publishedAt: new Date(),
      publishedById: userId,
      updatedById: userId,
    },
  });
}

export async function findScopedContractWithAgreement(
  db: Db,
  propertyIds: readonly string[],
  contractId: string,
) {
  return db.contract.findFirst({
    where: { id: contractId, ...inScope(propertyIds) },
    select: {
      id: true,
      organizationId: true,
      startDate: true,
      rent: true,
      currency: true,
      dueDay: true,
      electricityRate: true,
      waterRate: true,
      electricityRateCurrency: true,
      waterRateCurrency: true,
      room: {
        select: {
          unit: true,
          floor: {
            select: {
              property: {
                select: {
                  organizationId: true,
                  currency: true,
                  dueDay: true,
                  address: true,
                  commune: true,
                  district: true,
                  province: true,
                  postalCode: true,
                  country: true,
                  ownerName: true,
                  ownerSex: true,
                  ownerYear: true,
                  ownerNationalId: true,
                  ownerPhone: true,
                  ownerAddress: true,
                  rates: {
                    orderBy: { effectiveFrom: "desc" },
                    select: {
                      utility: true,
                      unitPrice: true,
                      currency: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      tenants: {
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
        take: 1,
        select: {
          tenant: {
            select: {
              id: true,
              name: true,
              nameKm: true,
              gender: true,
              birthYear: true,
              birthDate: true,
              ethnicity: true,
              occupation: true,
              nationalId: true,
              homeAddress: true,
              phone: true,
            },
          },
        },
      },
      endDate: true,
      deposits: {
        orderBy: { receivedAt: "asc" },
        take: 1,
        select: { amount: true, currency: true },
      },
      agreement: true,
    },
  });
}

type ScopedContract = NonNullable<
  Awaited<ReturnType<typeof findScopedContractWithAgreement>>
>;

export async function snapshotAgreementForNewContract(
  tx: Prisma.TransactionClient,
  contractId: string,
  organizationId: string | null | undefined,
) {
  if (!organizationId) return null;
  const latest = await latestPublishedTemplate(tx, organizationId);
  if (!latest || latest.version === null) return null;
  const snapshot = templateToSnapshot(latest);
  return tx.contractAgreement.create({
    data: {
      contractId,
      templateId: latest.id,
      templateVersion: latest.version,
      snapshot: snapshot as unknown as Prisma.InputJsonValue,
      minStayMonths: snapshot.rules.defaultMinStayMonths,
    },
  });
}

export function propertyLandlord(property: {
  ownerName: string | null;
  ownerSex: ScopedContract["room"]["floor"]["property"]["ownerSex"];
  ownerYear: number | null;
  ownerNationalId: string | null;
  ownerPhone: string | null;
  ownerAddress: string | null;
}): AgreementSnapshot["landlord"] {
  return {
    name: property.ownerName ?? "",
    sex: property.ownerSex ?? "",
    year: property.ownerYear ?? null,
    id: property.ownerNationalId ?? "",
    phone: property.ownerPhone ?? "",
    address: property.ownerAddress ?? "",
  };
}

function formatUtilityRate(
  value: Prisma.Decimal | null | undefined,
  currency: "USD" | "KHR",
): string {
  if (!value) return "";
  const plain = value
    .toString()
    .replace(/(\.\d*?[1-9])0+$/, "$1")
    .replace(/\.0+$/, "");
  return currency === "KHR" ? `${plain}៛` : `$${plain}`;
}

export function contractUtilityRates(contract: ScopedContract) {
  const property = contract.room.floor.property;
  const fallbackElectric = property.rates.find(
    (r) => r.utility === "electricity",
  );
  const fallbackWater = property.rates.find((r) => r.utility === "water");
  const electricityRate = contract.electricityRate
    ? formatUtilityRate(
        contract.electricityRate,
        contract.electricityRateCurrency ?? contract.currency,
      )
    : formatUtilityRate(
        fallbackElectric?.unitPrice,
        fallbackElectric?.currency ?? property.currency,
      );
  const waterRate = contract.waterRate
    ? formatUtilityRate(
        contract.waterRate,
        contract.waterRateCurrency ?? contract.currency,
      )
    : formatUtilityRate(
        fallbackWater?.unitPrice,
        fallbackWater?.currency ?? property.currency,
      );
  return { electricityRate, waterRate };
}

export function buildValuesForContractAgreement(contract: ScopedContract) {
  const row = contract.agreement!;
  const parsed = agreementSnapshotSchema.parse(row.snapshot);
  const custom = parsed.customValues as
    | Partial<Record<AgreementFieldKey, string>>
    | undefined;
  const frozen = parsed.frozenValues as
    | Partial<Record<AgreementFieldKey, string>>
    | undefined;
  const { electricityRate, waterRate } = contractUtilityRates(contract);
  const tenant = contract.tenants[0]?.tenant;
  const deposit = contract.deposits[0];
  const depositFormatted = deposit
    ? deposit.currency === "USD"
      ? String(Number(minorOf(deposit.amount, deposit.currency)) / 100)
      : minorOf(deposit.amount, deposit.currency).toString()
    : "";
  const rentFormatted =
    contract.currency === "USD"
      ? String(Number(minorOf(contract.rent, contract.currency)) / 100)
      : minorOf(contract.rent, contract.currency).toString();
  const live = buildAgreementFieldValues({
    rent: rentFormatted,
    deposit: depositFormatted,
    startDate: contract.startDate,
    minStayMonths: row.minStayMonths,
    dueDay:
      contract.dueDay ?? contract.room.floor.property.dueDay ?? parsed.rules.dueDay,
    lateFeePerDay: parsed.rules.lateFeePerDay,
    cutoffDay: parsed.rules.cutoffDay,
    electricityRate,
    waterRate,
    room: contract.room.unit,
    propertyAddress: fullAddress(contract.room.floor.property),
    tenant: tenant
      ? {
          name: tenant.nameKm || tenant.name,
          sex: tenant.gender,
          year: tenant.birthYear,
          birthDate: tenant.birthDate,
          ethnicity: tenant.ethnicity,
          occupation: tenant.occupation,
          nationalId: tenant.nationalId,
          homeAddress: tenant.homeAddress,
          phone: tenant.phone,
        }
      : undefined,
    landlord: propertyLandlord(contract.room.floor.property),
    signDate: row.signedAt,
  });
  const merged = custom ? { ...live, ...custom } : live;
  return {
    parsed: {
      ...parsed,
      customValues: custom,
      frozenValues: frozen,
    },
    values: frozen ? { ...merged, ...frozen } : merged,
    rentFormatted,
    depositFormatted,
    electricityRate,
    waterRate,
    tenant,
  };
}

export function toContractAgreementView(
  contract: ScopedContract,
  latestTemplateVersion: number | null = null,
): ContractAgreementView | null {
  const row = contract.agreement;
  if (!row) return null;
  const {
    parsed,
    values,
    rentFormatted,
    depositFormatted,
    electricityRate,
    waterRate,
    tenant,
  } = buildValuesForContractAgreement(contract);
  const missingFields = findMissingAgreementFields(parsed, values);
  return {
    id: row.id,
    contractId: row.contractId,
    templateId: row.templateId,
    templateVersion: row.templateVersion,
    latestTemplateVersion,
    snapshot: {
      ...parsed,
      landlord: propertyLandlord(contract.room.floor.property),
    },
    minStayMonths: row.minStayMonths,
    printedAt: row.printedAt?.toISOString() ?? null,
    signedAt: row.signedAt?.toISOString() ?? null,
    signedFilePaths: row.signedFilePaths,
    status: calculateAgreementStatus({
      printedAt: row.printedAt,
      signedAt: row.signedAt,
      signedFilePaths: row.signedFilePaths,
      missingFields,
    }),
    missingFields,
    rent: rentFormatted,
    deposit: depositFormatted,
    startDate: contract.startDate.toISOString().slice(0, 10),
    endDate: contract.endDate ? contract.endDate.toISOString().slice(0, 10) : null,
    room: contract.room.unit,
    propertyAddress: fullAddress(contract.room.floor.property),
    electricityRate,
    waterRate,
    tenant: tenant
      ? {
          id: tenant.id,
          name: tenant.name,
          nameKm: tenant.nameKm ?? "",
          sex: tenant.gender ?? "",
          year: tenant.birthYear ?? null,
          birthDate: tenant.birthDate
            ? tenant.birthDate.toISOString().slice(0, 10)
            : "",
          ethnicity: tenant.ethnicity ?? "",
          occupation: tenant.occupation ?? "",
          nationalId: tenant.nationalId ?? "",
          homeAddress: tenant.homeAddress ?? "",
          phone: tenant.phone ?? "",
        }
      : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}
