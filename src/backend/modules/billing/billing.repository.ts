import type { Prisma } from "@prisma/client";
import type { Currency } from "../../../shared/types/currency.types.ts";
import {
  automationSchema,
  billingPolicySchema,
  penaltyRuleSchema,
  type AutomationSettings,
  type BillingPolicy,
  type PenaltyRule,
} from "../../../shared/schemas/billing.schema.ts";
import {
  billableContractStatuses,
  defaultAutomation,
  settingKeys,
} from "./billing.constants.ts";
import type { RateBasis } from "../../../shared/schemas/property.schema.ts";
import {
  roomTerms,
  roomRate,
  billingDefaults,
  monthlyFees,
} from "./billing.fees.ts";
import { periodBounds } from "./billing.calculator.ts";
import type {
  ContractInput,
  ExchangeRateInput,
  MeterInput,
  Utility,
} from "./billing.types.ts";

export type Db = Prisma.TransactionClient;

// Prisma maps PostgreSQL DATE to midnight UTC.
export const asDate = (day: string) => new Date(day + "T00:00:00Z");
export const dayOf = (date: Date) => date.toISOString().slice(0, 10);

export function periodDates(period: string) {
  const { start, end } = periodBounds(period);
  return { start: asDate(start), end: asDate(end) };
}

const inScope = (propertyIds: readonly string[]) => ({
  room: { floor: { propertyId: { in: [...propertyIds] } } },
});

function contractSelect(start: Date, end: Date) {
  return {
    id: true,
    rent: true,
    currency: true,
    startDate: true,
    endDate: true,
    electricityRate: true,
    waterRate: true,
    dueDay: true,
    motorbikes: true,
    cars: true,
    occupants: { select: { stayFrom: true, movedOutOn: true } },
    renewedBy: { select: { startDate: true, status: true } },
    renewedFrom: {
      select: {
        endDate: true,
        invoices: {
          where: { period: start },
          orderBy: { kind: "asc" },
          select: {
            id: true,
            number: true,
            items: { where: { kind: "rent" }, select: { snapshot: true } },
          },
        },
      },
    },
    tenants: {
      orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
      take: 1,
      select: { tenant: { select: { id: true, name: true } } },
    },
    room: {
      select: {
        id: true,
        unit: true,
        ...roomTerms,
        floor: {
          select: {
            number: true,
            name: true,
            property: { select: { id: true, name: true, ...billingDefaults } },
          },
        },
        meters: {
          where: {
            AND: [
              { OR: [{ installedOn: null }, { installedOn: { lte: end } }] },
              { OR: [{ removedOn: null }, { removedOn: { gte: start } }] },
            ],
          },
          orderBy: { serial: "asc" },
          select: {
            id: true,
            serial: true,
            utility: true,
            // The latest two readings up to the period end: the current one
            // must fall inside the period, the other is its predecessor.
            readings: {
              where: { readingDate: { lte: end } },
              orderBy: { readingDate: "desc" },
              take: 2,
              select: { readingDate: true, value: true },
            },
          },
        },
      },
    },
    fees: {
      where: {
        AND: [
          { OR: [{ startsOn: null }, { startsOn: { lte: end } }] },
          { OR: [{ endsOn: null }, { endsOn: { gte: start } }] },
        ],
      },
      orderBy: { createdAt: "asc" },
      select: {
        kind: true,
        description: true,
        amountMinor: true,
        currency: true,
      },
    },
    charges: {
      where: { period: start, approvedAt: { not: null } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        kind: true,
        description: true,
        amountMinor: true,
        currency: true,
      },
    },
    invoices: {
      where: { period: start },
      orderBy: { kind: "asc" },
      select: { id: true, number: true },
    },
  } satisfies Prisma.ContractSelect;
}

export type Rate = {
  unitPrice: string;
  currency: Currency;
  basis: RateBasis;
};

// People living in the room at the end of the month, or on the contract's last
// day when it ends sooner.
function residents(
  row: {
    endDate: Date | null;
    occupants: { stayFrom: Date; movedOutOn: Date | null }[];
  },
  end: Date,
) {
  const day = row.endDate && row.endDate < end ? row.endDate : end;
  const living = row.occupants.filter(
    ({ stayFrom, movedOutOn }) =>
      stayFrom <= day && (!movedOutOn || movedOutOn >= day),
  );
  return Math.max(1, living.length);
}

export function contractReference(id: string, startDate: Date) {
  return `RC-${startDate.getUTCFullYear()}-${id.slice(-4).toUpperCase()}`;
}

function meterInput(
  meter: {
    id: string;
    serial: string;
    readings: { readingDate: Date; value: Prisma.Decimal }[];
  },
  start: Date,
  leaseStart: Date | null,
): MeterInput {
  const [latest, before] = meter.readings;
  // The reading taken on the move-in day opens the lease. Alone it shows no
  // usage by this tenant, so the period still needs a later reading.
  const opening =
    !!leaseStart && latest?.readingDate.getTime() === leaseStart.getTime();
  const current =
    latest && latest.readingDate >= start && !opening ? latest : null;
  const previous = current ? before : latest;
  return {
    meterId: meter.id,
    serial: meter.serial,
    current: current ? current.value.toString() : null,
    previous: current && previous ? previous.value.toString() : null,
  };
}

export async function loadContracts(
  db: Db,
  propertyIds: readonly string[],
  period: string,
  contractIds?: readonly string[],
): Promise<ContractInput[]> {
  const { start, end } = periodDates(period);
  const rows = await db.contract.findMany({
    where: {
      ...inScope(propertyIds),
      ...(contractIds ? { id: { in: [...contractIds] } } : {}),
      status: { in: [...billableContractStatuses] },
      startDate: { lte: end },
      OR: [{ endDate: null }, { endDate: { gte: start } }],
    },
    orderBy: [{ room: { unit: "asc" } }, { id: "asc" }],
    select: contractSelect(start, end),
  });
  const rates = await loadRates(
    db,
    [...new Set(rows.map((row) => row.room.floor.property.id))],
    end,
  );
  return rows.map((row) => {
    const { room } = row;
    const property = room.floor.property;
    const { leaves, enters, invoice } = renewalMonth(row, start, end);
    const custom = { electricity: row.electricityRate, water: row.waterRate };
    const fixedWater = row.fees.some(
      (fee) => fee.kind === "water" && fee.amountMinor > 0n,
    );
    const waterRate = rates.get(property.id + ":water");
    // The contract's own water rate is always by meter.
    const flat =
      !leaves && !fixedWater && !custom.water && waterRate
        ? waterRate.basis
        : "metered";
    const utility = (kind: Utility) => ({
      // Water is charged one way only: a fixed fee, by person or room, or by
      // meter.
      flat:
        kind === "water" && flat !== "metered"
          ? { unit: flat, quantity: flat === "room" ? 1 : residents(row, end) }
          : undefined,
      meters:
        leaves || (kind === "water" && (fixedWater || flat !== "metered"))
          ? []
          : room.meters
              .filter((meter) => meter.utility === kind)
              .map((meter) =>
                meterInput(meter, start, enters ? null : row.startDate),
              ),
      rate: custom[kind]
        ? { unitPrice: custom[kind].toString(), currency: row.currency }
        : (roomRate(room, kind) ??
          rates.get(property.id + ":" + kind) ?? {
            unitPrice: "0",
            currency: room.currency,
          }),
    });
    const tenant = row.tenants[0]?.tenant;
    return {
      id: row.id,
      reference: contractReference(row.id, row.startDate),
      tenantId: tenant?.id ?? "",
      tenant: tenant?.name ?? "",
      propertyId: property.id,
      property: property.name,
      floor: room.floor.name ?? String(room.floor.number),
      roomId: room.id,
      room: room.unit,
      currency: row.currency,
      rent: row.rent.toString(),
      startDate: dayOf(row.startDate),
      endDate: row.endDate ? dayOf(row.endDate) : null,
      fees: leaves
        ? []
        : monthlyFees(row, property, room).map(
            ({ description, amountMinor, currency }) => ({
              description,
              amountMinor,
              currency,
            }),
          ),
      charges: row.charges,
      electricity: utility("electricity"),
      water: utility("water"),
      invoice,
      dueDay: row.dueDay ?? property.dueDay,
      changeover: leaves || enters,
    };
  });
}

type RenewalRow = Prisma.ContractGetPayload<{
  select: ReturnType<typeof contractSelect>;
}>;

// A renewal can start inside a month. Then the old contract (leaves) bills its
// days of rent, and the new one (enters) bills the rest with the month's fees
// and usage. A month the old contract billed in full is not billed again.
function renewalMonth(row: RenewalRow, start: Date, end: Date) {
  const next = row.renewedBy;
  const leaves =
    !!next &&
    next.status !== "draft" &&
    next.startDate >= start &&
    next.startDate <= end;
  const before = row.renewedFrom;
  const enters =
    !!before?.endDate && before.endDate >= start && row.startDate >= start;
  let invoice = row.invoices[0] ?? null;
  const earlier = enters ? before.invoices[0] : undefined;
  if (!invoice && earlier) {
    const shared = earlier.items.some(
      ({ snapshot }) =>
        !!(snapshot as Record<string, unknown> | null)?.changeover,
    );
    if (!shared) invoice = { id: earlier.id, number: earlier.number };
  }
  return { leaves, enters, invoice };
}

// The tariff in force on the last day of the period, per property and utility.
export async function loadRates(db: Db, propertyIds: string[], end: Date) {
  const rates = new Map<string, Rate>();
  if (!propertyIds.length) return rates;
  const rows = await db.utilityRate.findMany({
    where: { propertyId: { in: propertyIds }, effectiveFrom: { lte: end } },
    orderBy: { effectiveFrom: "desc" },
    select: {
      propertyId: true,
      utility: true,
      unitPrice: true,
      currency: true,
      basis: true,
    },
  });
  for (const row of rows) {
    const key = row.propertyId + ":" + row.utility;
    if (!rates.has(key))
      rates.set(key, {
        unitPrice: row.unitPrice.toString(),
        currency: row.currency,
        basis: row.basis,
      });
  }
  return rates;
}

// KHR per USD effective on or before the period end.
export async function loadExchangeRate(
  db: Db,
  period: string,
): Promise<ExchangeRateInput> {
  const { end } = periodDates(period);
  const row = await db.exchangeRate.findFirst({
    where: { base: "USD", quote: "KHR", effectiveDate: { lte: end } },
    orderBy: { effectiveDate: "desc" },
  });
  return row
    ? { rate: row.rate.toString(), date: dayOf(row.effectiveDate) }
    : null;
}

async function setting(db: Db, key: string) {
  return (await db.setting.findUnique({ where: { key } }))?.value ?? null;
}

export async function loadPolicy(db: Db): Promise<BillingPolicy> {
  const parsed = billingPolicySchema.safeParse(
    (await setting(db, settingKeys.policy)) ?? {},
  );
  return parsed.success ? parsed.data : billingPolicySchema.parse({});
}

// Null unless an owner stored a complete, approved rule.
export async function loadPenaltyRule(db: Db): Promise<PenaltyRule | null> {
  const parsed = penaltyRuleSchema.safeParse(
    await setting(db, settingKeys.penalty),
  );
  return parsed.success ? parsed.data : null;
}

export async function loadAutomation(db: Db) {
  const value = await setting(db, settingKeys.automation);
  const parsed = automationSchema.safeParse(value);
  return {
    settings: parsed.success ? parsed.data : defaultAutomation,
    configured: parsed.success,
  };
}

export async function saveAutomation(db: Db, settings: AutomationSettings) {
  await db.setting.upsert({
    where: { key: settingKeys.automation },
    update: { value: settings },
    create: { key: settingKeys.automation, value: settings },
  });
}

export async function loadProperties(db: Db, propertyIds: readonly string[]) {
  return db.property.findMany({
    where: { id: { in: [...propertyIds] } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

// Issued and paid regular invoices of the period with confirmed allocations.
export async function loadPeriodInvoices(
  db: Db,
  propertyIds: readonly string[],
  period: string,
) {
  const { start } = periodDates(period);
  return db.invoice.findMany({
    where: {
      period: start,
      status: { in: ["issued", "paid"] },
      contract: inScope(propertyIds),
    },
    select: {
      currency: true,
      totalMinor: true,
      allocations: {
        where: { payment: { status: "paid" } },
        select: { amount: true, payment: { select: { method: true } } },
      },
    },
  });
}

export async function loadOverdueInvoices(
  db: Db,
  propertyIds: readonly string[],
  today: string,
) {
  return db.invoice.findMany({
    where: {
      status: "issued",
      dueDate: { lt: asDate(today) },
      contract: inScope(propertyIds),
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    select: {
      id: true,
      number: true,
      currency: true,
      dueDate: true,
      totalMinor: true,
      items: { where: { kind: "penalty" }, select: { sourceKey: true } },
      allocations: {
        where: { payment: { status: "paid" } },
        select: { amount: true },
      },
      contract: {
        select: {
          room: {
            select: {
              unit: true,
              floor: {
                select: {
                  property: {
                    select: { id: true, name: true, ...billingDefaults },
                  },
                },
              },
            },
          },
          tenants: {
            orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
            take: 1,
            select: { tenant: { select: { name: true } } },
          },
        },
      },
    },
  });
}

export async function loadHistory(db: Db, action: string, take = 20) {
  return db.auditLog.findMany({
    where: { action, entity: "billing" },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, createdAt: true, metadata: true },
  });
}
