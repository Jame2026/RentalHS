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
  auditActions,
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
import { addDays } from "../../../shared/utils/contract.ts";
import { periodBounds } from "./billing.calculator.ts";
import type {
  ContractInput,
  ExchangeRateInput,
  MeterInput,
  Utility,
} from "./billing.types.ts";

export type Db = Prisma.TransactionClient;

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
    number: true,
    rent: true,
    currency: true,
    startDate: true,
    endDate: true,
    electricityRate: true,
    waterRate: true,
    electricityRateCurrency: true,
    waterRateCurrency: true,
    dueDay: true,
    motorbikes: true,
    cars: true,
    occupants: { select: { stayFrom: true, movedOutOn: true } },
    assignment: { select: { people: true } },
    renewedBy: { select: { startDate: true, status: true, roomId: true } },
    renewedFrom: {
      select: {
        roomId: true,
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
      select: { tenant: { select: { id: true, name: true, nameKm: true } } },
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
            property: {
              select: {
                id: true,
                name: true,
                organizationId: true,
                ...billingDefaults,
              },
            },
          },
        },
        meters: {
          where: {
            AND: [
              { OR: [{ installedOn: null }, { installedOn: { lte: end } }] },
              { OR: [{ removedOn: null }, { removedOn: { gte: start } }] },
            ],
          },
          orderBy: [
            { installedOn: { sort: "asc", nulls: "first" } },
            { serial: "asc" },
          ],
          select: {
            id: true,
            serial: true,
            utility: true,
            installedOn: true,
            removedOn: true,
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

function residents(
  row: {
    assignment: { people: number } | null;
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
  return Math.max(1, living.length, row.assignment?.people ?? 1);
}

type Reading = { readingDate: Date; value: Prisma.Decimal };

// The month's readings and the last one before it, newest first. Older ones
// are never used, so the cost does not grow with every month of history.
async function loadReadings(
  db: Db,
  meterIds: string[],
  start: Date,
  end: Date,
) {
  const readings = new Map<string, Reading[]>();
  if (!meterIds.length) return readings;
  const first = dayOf(start);
  const rows = await db.$queryRaw<(Reading & { meterId: string })[]>`
    SELECT meter_id AS "meterId", reading_date AS "readingDate", value
    FROM meter_readings
    WHERE meter_id = ANY(${meterIds}::text[])
      AND reading_date BETWEEN ${first}::date AND ${dayOf(end)}::date
    UNION ALL
    SELECT m.id, r.reading_date, r.value
    FROM unnest(${meterIds}::text[]) AS m(id)
    CROSS JOIN LATERAL (
      SELECT reading_date, value FROM meter_readings
      WHERE meter_id = m.id AND reading_date < ${first}::date
      ORDER BY reading_date DESC LIMIT 1
    ) r
    ORDER BY "readingDate" DESC`;
  for (const { meterId, readingDate, value } of rows) {
    const list = readings.get(meterId);
    if (list) list.push({ readingDate, value });
    else readings.set(meterId, [{ readingDate, value }]);
  }
  return readings;
}

function meterInput(
  meter: {
    id: string;
    serial: string;
    installedOn: Date | null;
    removedOn: Date | null;
  },
  readings: Reading[],
  start: Date,
  leaseStart: Date | null,
): MeterInput {
  const [latest] = readings;
  const from = Math.max(
    leaseStart?.getTime() ?? 0,
    meter.installedOn?.getTime() ?? 0,
  );
  const opens = (row: { readingDate: Date }) =>
    row.readingDate < start || row.readingDate.getTime() <= from;
  // Replaced on the day it was opened: nothing was used on it.
  const closing =
    !!meter.removedOn &&
    latest?.readingDate.getTime() === meter.removedOn.getTime();
  const current = latest && (closing || !opens(latest)) ? latest : null;
  // Usage starts at the last reading before the period or the opening one, so
  // extra readings during the month never hide part of it.
  const previous = readings.find(opens);
  return {
    meterId: meter.id,
    serial: meter.serial,
    current: current ? current.value.toString() : null,
    previous: previous ? previous.value.toString() : null,
    ...(meter.removedOn ? { removed: true } : {}),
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
  const readings = await loadReadings(
    db,
    rows.flatMap((row) => row.room.meters.map((meter) => meter.id)),
    start,
    end,
  );
  const rates = await loadRates(
    db,
    [...new Set(rows.map((row) => row.room.floor.property.id))],
    end,
  );
  const exchangeRates = await loadOwnRates(
    db,
    [...new Set(rows.map((row) => row.room.floor.property.organizationId))],
    end,
  );
  return rows.map((row) => {
    const { room } = row;
    const property = room.floor.property;
    const { leaves, enters, moved, invoice } = renewalMonth(row, start, end);
    const custom = { electricity: row.electricityRate, water: row.waterRate };
    const fixedWater = row.fees.some(
      (fee) => fee.kind === "water" && fee.amountMinor > 0n,
    );
    const waterRate = rates.get(property.id + ":water");
    const basis =
      !fixedWater && !custom.water && waterRate ? waterRate.basis : "metered";
    const flat = leaves ? "metered" : basis;
    const utility = (kind: Utility) => ({
      flat:
        kind === "water" && flat !== "metered"
          ? { unit: flat, quantity: flat === "room" ? 1 : residents(row, end) }
          : undefined,
      meters:
        (leaves && !moved) ||
        (kind === "water" && (fixedWater || basis !== "metered"))
          ? []
          : room.meters
              .filter(
                (meter) =>
                  meter.utility === kind &&
                  ((enters && !moved) ||
                    !meter.removedOn ||
                    meter.removedOn > row.startDate),
              )
              .map((meter) =>
                meterInput(
                  meter,
                  readings.get(meter.id) ?? [],
                  start,
                  enters && !moved ? null : row.startDate,
                ),
              ),
      rate: custom[kind]
        ? {
            unitPrice: custom[kind].toString(),
            currency: row[`${kind}RateCurrency`] ?? row.currency,
          }
        : (roomRate(room, kind) ??
          rates.get(property.id + ":" + kind) ?? {
            unitPrice: "0",
            currency: room.currency,
          }),
    });
    const tenant = row.tenants[0]?.tenant;
    return {
      id: row.id,
      reference: row.number,
      tenantId: tenant?.id ?? "",
      tenant: tenant?.name ?? "",
      tenantKm: tenant?.nameKm ?? "",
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
      exchangeRate: exchangeRates.get(property.organizationId),
      changeover: leaves || enters,
      ...(leaves && moved
        ? { rentUntil: addDays(dayOf(row.renewedBy!.startDate), -1) }
        : {}),
    };
  });
}

type RenewalRow = Prisma.ContractGetPayload<{
  select: ReturnType<typeof contractSelect>;
}>;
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
  const other = leaves ? next : enters ? before : null;
  const moved = !!other && other.roomId !== row.room.id;
  let invoice = row.invoices[0] ?? null;
  const earlier = enters ? before.invoices[0] : undefined;
  if (!invoice && earlier) {
    const shared = earlier.items.some(
      ({ snapshot }) =>
        !!(snapshot as Record<string, unknown> | null)?.changeover,
    );
    if (!shared) invoice = { id: earlier.id, number: earlier.number };
  }
  return { leaves, enters, moved, invoice };
}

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

const usdToKhr = (end: Date) =>
  ({
    base: "USD",
    quote: "KHR",
    effectiveDate: { lte: end },
  }) as const;

export async function loadOwnRates(
  db: Db,
  organizationIds: string[],
  end: Date,
) {
  const rates = new Map<string, NonNullable<ExchangeRateInput>>();
  if (!organizationIds.length) return rates;
  const rows = await db.exchangeRate.findMany({
    where: { ...usdToKhr(end), organizationId: { in: organizationIds } },
    orderBy: { effectiveDate: "desc" },
  });
  for (const row of rows)
    if (row.organizationId && !rates.has(row.organizationId))
      rates.set(row.organizationId, {
        rate: row.rate.toString(),
        date: dayOf(row.effectiveDate),
      });
  return rates;
}

export async function loadExchangeRate(
  db: Db,
  period: string,
): Promise<ExchangeRateInput> {
  const { end } = periodDates(period);
  const row = await db.exchangeRate.findFirst({
    where: { ...usdToKhr(end), organizationId: null },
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
  return db.setting.upsert({
    select: { id: true },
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
      exchangeRate: true,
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

export function loadGenerationBatch(db: Db, userId: string, recordId: string) {
  return db.activityLog.findFirst({
    where: { userId, recordId, recordType: "billing", action: auditActions.generate },
    select: { messageValues: true },
  });
}

export function loadGeneratedInvoices(db: Db, propertyIds: string[], ids: string[]) {
  return db.invoice.findMany({
    where: { id: { in: ids }, kind: "monthly", contract: inScope(propertyIds) },
    select: {
      id: true, contractId: true, number: true, period: true, currency: true,
      totalMinor: true, snapshot: true,
      contract: { select: { room: { select: { floor: { select: { propertyId: true } } } } } },
    },
  });
}
