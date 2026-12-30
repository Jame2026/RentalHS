import { billingDefaults, monthlyFees } from "../billing/billing.fees.ts";
import { roomTerms, roomRate } from "../billing/billing.fees.ts";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { ContractQuery } from "../../../shared/schemas/contract.schema.ts";
import type {
  ContractAgreementSummary,
  ContractDepositView,
  ContractDetail,
  ContractMeter,
  ContractRate,
  ContractRow,
  ContractState,
} from "../../../shared/types/contract.types.ts";
import { agreementSnapshotSchema } from "../../../shared/schemas/agreement.schema.ts";
import { fullAddress } from "../../../shared/utils/address.ts";
import {
  buildAgreementFieldValues,
  calculateAgreementStatus,
  findMissingAgreementFields,
} from "../../../shared/utils/agreement-template.ts";
import type { Currency } from "../../../shared/types/currency.types.ts";
import {
  contractState,
  daysRemaining,
  maskId,
} from "../../../shared/utils/contract.ts";
import { localDate } from "../../../shared/utils/date.ts";
import {
  asDate,
  dayOf,
  loadPolicy,
  loadRates,
} from "../billing/billing.repository.ts";
import {
  depositStatus,
  depositTotals,
} from "../deposits/deposit.calculator.ts";
import { unpaidInvoices } from "../deposits/deposit.repository.ts";
import { minorOf } from "../tenant-ledger/tenant-ledger.repository.ts";
import { fixedFees, inScope, type Db } from "./contract.common.ts";

const person = (user: { name: string | null; email: string | null } | null) =>
  user?.name ?? user?.email ?? null;
const by = { select: { name: true, email: true } };

const rowSelect = {
  id: true,
  number: true,
  startDate: true,
  endDate: true,
  status: true,
  rent: true,
  currency: true,
  renewedFromId: true,
  renewedBy: {
    select: { id: true, number: true, status: true, startDate: true },
  },
  tenants: {
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }, { tenantId: "asc" }],
    take: 1,
    select: {
      tenant: {
        select: {
          id: true,
          name: true,
          nameKm: true,
          email: true,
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
  deposits: {
    orderBy: { receivedAt: "asc" },
    take: 1,
    select: { amount: true, currency: true },
  },
  agreement: {
    select: {
      snapshot: true,
      minStayMonths: true,
      printedAt: true,
      signedAt: true,
      signedFilePaths: true,
    },
  },
  room: {
    select: {
      id: true,
      unit: true,
      capacity: true,
      ...roomTerms,
      roomType: { select: { name: true } },
      floor: {
        select: {
          property: {
            select: {
              id: true,
              name: true,
              address: true,
              commune: true,
              district: true,
              province: true,
              postalCode: true,
              country: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.ContractSelect;
type RowRecord = Prisma.ContractGetPayload<{ select: typeof rowSelect }>;

const liveRenewal = (row: RowRecord) =>
  row.renewedBy && row.renewedBy.status !== "draft" ? row.renewedBy : null;

function agreementSummaryOf(row: RowRecord): ContractAgreementSummary | null {
  if (!row.agreement) return null;
  const parsed = agreementSnapshotSchema.safeParse(row.agreement.snapshot);
  if (!parsed.success) return null;
  const snapshot = parsed.data;
  const tenant = row.tenants[0]?.tenant;
  const deposit = row.deposits[0];
  const rentFormatted =
    row.currency === "USD"
      ? String(Number(minorOf(row.rent, row.currency)) / 100)
      : minorOf(row.rent, row.currency).toString();
  const depositFormatted = deposit
    ? deposit.currency === "USD"
      ? String(Number(minorOf(deposit.amount, deposit.currency)) / 100)
      : minorOf(deposit.amount, deposit.currency).toString()
    : "";
  const live = buildAgreementFieldValues({
    rent: rentFormatted,
    deposit: depositFormatted,
    startDate: row.startDate,
    minStayMonths: row.agreement.minStayMonths,
    dueDay: snapshot.rules.dueDay,
    lateFeePerDay: snapshot.rules.lateFeePerDay,
    cutoffDay: snapshot.rules.cutoffDay,
    room: row.room.unit,
    propertyAddress: fullAddress(row.room.floor.property),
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
    landlord: snapshot.landlord,
    signDate: row.agreement.signedAt,
  });
  const values = snapshot.frozenValues
    ? { ...live, ...snapshot.frozenValues }
    : live;
  const missingFields = findMissingAgreementFields(snapshot, values);
  return {
    status: calculateAgreementStatus({
      printedAt: row.agreement.printedAt,
      signedAt: row.agreement.signedAt,
      signedFilePaths: row.agreement.signedFilePaths,
      missingFields,
    }),
    missingCount: missingFields.length,
  };
}

function toRow(row: RowRecord, today: string): ContractRow {
  const endDate = row.endDate ? dayOf(row.endDate) : null;
  return {
    id: row.id,
    reference: row.number,
    tenant: row.tenants[0]?.tenant.name ?? "",
    property: row.room.floor.property.name,
    room: row.room.unit,
    startDate: dayOf(row.startDate),
    endDate,
    currency: row.currency,
    rentMinor: minorOf(row.rent, row.currency).toString(),
    state: contractState(
      {
        status: row.status,
        endDate,
        renewed: !!liveRenewal(row),
        renewal: !!row.renewedFromId,
      },
      today,
    ),
    agreement: agreementSummaryOf(row),
  };
}

// The database side of contractState.
function stateWhere(
  state: ContractState,
  today: Date,
): Prisma.ContractWhereInput {
  const renewed = { renewedBy: { is: { status: { not: "draft" as const } } } };
  switch (state) {
    case "active":
      return {
        status: "active",
        OR: [{ endDate: null }, { endDate: { gte: today } }],
      };
    case "expired":
      return {
        OR: [
          { status: "active", endDate: { lt: today } },
          { status: "expired", NOT: renewed },
        ],
      };
    case "renewed":
      return { status: "expired", ...renewed };
    case "ended":
      return { status: "terminated" };
    case "transferred":
      return { status: "transferred" };
    case "scheduled":
      return { status: "scheduled" };
    case "cancelled":
      return { status: "draft", renewedFromId: { not: null } };
    default:
      return { status: "draft", renewedFromId: null };
  }
}

export async function listContracts(
  db: Db,
  propertyIds: readonly string[],
  { q, state, agreement, page, limit }: ContractQuery,
  today = localDate(),
): Promise<{ rows: ContractRow[]; total: number }> {
  const text = { contains: q, mode: "insensitive" as const };
  const where: Prisma.ContractWhereInput = {
    AND: [
      inScope(propertyIds),
      state ? stateWhere(state, asDate(today)) : {},
      agreement === "signed"
        ? {
            agreement: {
              is: {
                signedAt: { not: null },
                NOT: { signedFilePaths: { equals: [] } },
              },
            },
          }
        : agreement === "waiting_for_thumbprints"
          ? {
              agreement: {
                is: {
                  printedAt: { not: null },
                  OR: [
                    { signedAt: null },
                    { signedFilePaths: { equals: [] } },
                  ],
                },
              },
            }
          : agreement === "details_missing" || agreement === "ready_to_print"
            ? {
                agreement: {
                  is: {
                    printedAt: null,
                    OR: [
                      { signedAt: null },
                      { signedFilePaths: { equals: [] } },
                    ],
                  },
                },
              }
            : {},
      q
        ? {
            OR: [
              { room: { unit: text } },
              {
                tenants: {
                  some: {
                    tenant: {
                      OR: [{ name: text }, { nameKm: text }, { phone: text }],
                    },
                  },
                },
              },
            ],
          }
        : {},
    ],
  };
  // Statuses details_missing / ready_to_print depend on rendered snapshot
  // fields, so filter them after mapping in the same single query.
  if (agreement === "details_missing" || agreement === "ready_to_print") {
    const rows = (
      await db.contract.findMany({
        where,
        orderBy: [{ startDate: "desc" }, { id: "desc" }],
        select: rowSelect,
      })
    )
      .map((row) => toRow(row, today))
      .filter((row) => row.agreement?.status === agreement);
    return {
      rows: rows.slice((page - 1) * limit, page * limit),
      total: rows.length,
    };
  }
  const [total, rows] = await Promise.all([
    db.contract.count({ where }),
    db.contract.findMany({
      where,
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
      select: rowSelect,
    }),
  ]);
  return { rows: rows.map((row) => toRow(row, today)), total };
}

// Confirmed payments of the contract's tenants that no invoice has used. The
// same rows allocateAdvance spends.
export async function unusedAdvance(
  db: Db,
  contractId: string,
  currency: Currency,
) {
  const payments = await db.payment.findMany({
    where: {
      status: "paid",
      currency,
      tenant: { contracts: { some: { contractId } } },
    },
    select: { amount: true, allocations: { select: { amount: true } } },
  });
  let free = 0n;
  for (const { amount, allocations } of payments) {
    let left = minorOf(amount, currency);
    for (const part of allocations) left -= minorOf(part.amount, currency);
    if (left > 0n) free += left;
  }
  return free;
}

// Meters in service whose usage this contract pays for. Water with a fixed
// fee, or charged by person or room, is not metered.
export async function billedMeters(
  db: Db,
  contractId: string,
  on = localDate(),
): Promise<ContractMeter[]> {
  const contract = await db.contract.findUniqueOrThrow({
    where: { id: contractId },
    select: {
      waterRate: true,
      fees: { where: { kind: "water", amountMinor: { gt: 0 } } },
      room: {
        select: {
          floor: { select: { propertyId: true } },
          meters: {
            where: { removedOn: null },
            orderBy: [{ utility: "desc" }, { serial: "asc" }],
            select: {
              id: true,
              serial: true,
              utility: true,
              readings: { orderBy: { readingDate: "desc" }, take: 1 },
            },
          },
        },
      },
    },
  });
  const { propertyId } = contract.room.floor;
  const shared = (await loadRates(db, [propertyId], asDate(on))).get(
    propertyId + ":water",
  );
  const metered =
    !contract.fees.length &&
    (!!contract.waterRate || !shared || shared.basis === "metered");
  return contract.room.meters
    .filter((meter) => meter.utility !== "water" || metered)
    .map(({ readings: [last], ...meter }) => ({
      ...meter,
      value: last?.value.toString() ?? null,
      date: last ? dayOf(last.readingDate) : null,
    }));
}

async function depositView(
  db: Db,
  contractId: string,
  currency: Currency,
): Promise<ContractDepositView | null> {
  const rows = (
    await db.deposit.findMany({
      where: { contractId },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      include: { transactions: true },
    })
  )
    .map((row) => {
      const amount = minorOf(row.amount, currency);
      return { row, amount, totals: depositTotals(amount, row.transactions) };
    })
    .filter(({ totals }) => totals.voided === 0n);
  if (!rows.length) return null;
  const total = (key: "applied" | "refunded" | "forfeited" | "remaining") =>
    rows.reduce((sum, { totals }) => sum + totals[key], 0n);
  const amount = rows.reduce((sum, item) => sum + item.amount, 0n);
  const remaining = total("remaining");
  const [{ row: first }] = rows;
  return {
    status: depositStatus(amount, { voided: 0n, remaining }),
    count: rows.length,
    receivedOn: localDate(first.receivedAt),
    method: first.method,
    reference: first.reference,
    amountMinor: amount.toString(),
    appliedMinor: total("applied").toString(),
    refundedMinor: total("refunded").toString(),
    forfeitedMinor: total("forfeited").toString(),
    heldMinor: remaining.toString(),
  };
}

export type StoredDetail = Omit<
  ContractDetail,
  "can" | "emailBlock" | "sample"
> & {
  propertyId: string;
};

export async function contractDetail(
  db: PrismaClient,
  propertyIds: readonly string[],
  id: string,
  today = localDate(),
): Promise<StoredDetail | null> {
  const found = await db.contract.findFirst({
    where: { id, ...inScope(propertyIds) },
    select: {
      ...rowSelect,
      electricityRate: true,
      waterRate: true,
      electricityRateCurrency: true,
      waterRateCurrency: true,
      dueDay: true,
      motorbikes: true,
      cars: true,
      movedOutOn: true,
      createdAt: true,
      updatedAt: true,
      createdBy: by,
      fees: { orderBy: { createdAt: "asc" } },
      renewedFrom: {
        select: { id: true, number: true, startDate: true, status: true },
      },
      documents: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: { uploadedBy: by },
      },
      emails: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!found) return null;
  const { currency } = found;
  const property = found.room.floor.property;
  // Before a renewal starts, the people living there are on the old contract.
  const livesOn =
    found.status === "scheduled" && found.renewedFrom
      ? found.renewedFrom.id
      : id;
  const [
    defaults,
    occupants,
    rates,
    policy,
    deposit,
    invoices,
    advance,
    meters,
  ] = await Promise.all([
    db.property.findUniqueOrThrow({
      where: { id: property.id },
      select: billingDefaults,
    }),
    db.contractOccupant.findMany({
      where: { contractId: livesOn },
      orderBy: [
        { movedOutOn: { sort: "asc", nulls: "first" } },
        { createdAt: "asc" },
        { id: "asc" },
      ],
      include: {
        tenant: {
          select: { name: true, phone: true, email: true, birthDate: true },
        },
      },
    }),
    loadRates(db, [property.id], asDate(today)),
    loadPolicy(db),
    depositView(db, id, currency),
    unpaidInvoices(db, id, currency),
    unusedAdvance(db, id, currency),
    billedMeters(db, id, today),
  ]);
  const row = toRow(found, today);
  const fee = (kind: string) =>
    found.fees.find((item) => item.kind === kind)?.amountMinor.toString() ??
    null;
  const rate = (
    kind: "electricity" | "water",
    own: Prisma.Decimal | null,
  ): ContractRate | null => {
    if (own)
      return {
        unitPrice: own.toString(),
        currency: found[`${kind}RateCurrency`] ?? currency,
        isDefault: false,
        basis: "metered",
      };
    const shared = rates.get(property.id + ":" + kind);
    const override = roomRate(found.room, kind);
    if (override)
      return {
        ...override,
        basis: shared?.basis ?? "metered",
        isDefault: true,
      };
    return shared ? { ...shared, isDefault: true } : null;
  };
  const link = (
    contract: { id: string; number: string; startDate: Date } | null,
    transferred: boolean,
  ) =>
    contract && {
      id: contract.id,
      reference: contract.number,
      startDate: dayOf(contract.startDate),
      ...(transferred ? { transferred } : {}),
    };
  const tenant = found.tenants[0]?.tenant;
  const [email] = found.emails;
  return {
    ...row,
    propertyId: property.id,
    tenantId: tenant?.id ?? "",
    tenantEmail: tenant?.email ?? null,
    roomId: found.room.id,
    roomType: found.room.roomType?.name ?? null,
    capacity: found.room.capacity,
    daysRemaining: daysRemaining(row.endDate, today),
    dueDay: found.dueDay,
    defaultDueDay: defaults.dueDay,
    defaultDueDays: policy.dueDays,
    waterFeeMinor: fee("water") ?? "0",
    trashFeeMinor: fee("trash"),
    internetFeeMinor: fee("internet"),
    maintenanceFeeMinor: fee("maintenance"),
    currencies: {
      ...Object.fromEntries(
        fixedFees.flatMap(({ kind, field }) => {
          const own = found.fees.find((item) => item.kind === kind);
          return own ? [[field, own.currency]] : [];
        }),
      ),
      ...(found.electricityRate && {
        electricityRate: found.electricityRateCurrency ?? currency,
      }),
      ...(found.waterRate && {
        waterRate: found.waterRateCurrency ?? currency,
      }),
    },
    motorbikes: found.motorbikes,
    cars: found.cars,
    monthlyFees: monthlyFees(found, defaults, found.room)
      .filter((item) => item.kind !== "water")
      .map(({ kind, description, amountMinor, currency, isDefault }) => ({
        kind,
        description,
        amountMinor: amountMinor.toString(),
        currency,
        isDefault,
      })),
    advanceMinor: advance.toString(),
    electricityRate: rate("electricity", found.electricityRate),
    waterRate: rate("water", found.waterRate),
    movedOutOn: found.movedOutOn ? dayOf(found.movedOutOn) : null,
    createdBy: person(found.createdBy),
    createdOn: localDate(found.createdAt),
    version: found.updatedAt.toISOString(),
    occupants: occupants.map((item) => {
      const birthDate = (item.tenant ?? item).birthDate;
      return {
        id: item.id,
        tenantId: item.tenantId,
        name: item.tenant?.name ?? item.name,
        relationship: item.relationship,
        contact: item.tenant ? item.tenant.phone : item.contact,
        email: item.tenant?.email ?? null,
        birthDate: birthDate ? dayOf(birthDate) : null,
        idMasked: item.idNumber ? maskId(item.idNumber) : null,
        stayFrom: dayOf(item.stayFrom),
        movedOutOn: item.movedOutOn ? dayOf(item.movedOutOn) : null,
      };
    }),
    occupantCount: occupants.filter((item) => !item.movedOutOn).length,
    documents: found.documents.map((item) => ({
      id: item.id,
      fileName: item.fileName,
      mimeType: item.mimeType,
      sizeBytes: item.sizeBytes,
      uploadedBy: person(item.uploadedBy),
      uploadedAt: localDate(item.createdAt),
      current: !item.replacedAt,
    })),
    deposit,
    invoices,
    meters,
    renewedFrom: link(
      found.renewedFrom,
      found.renewedFrom?.status === "transferred",
    ),
    renewedBy: link(liveRenewal(found), found.status === "transferred"),
    lastEmail: email
      ? {
          recipient: email.recipient,
          status: email.status,
          at: email.createdAt.toISOString(),
        }
      : null,
  };
}
