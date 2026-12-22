import { systemName } from "@/shared/constants/brand";
import type { Currency } from "@/shared/types/currency.types";
import type {
  LedgerEntryDetail,
  LedgerPage,
  LedgerRow,
  LedgerSummary,
  RecordPaymentResult,
} from "@/shared/types/tenant-ledger.types";
import type {
  LedgerFilter,
  LedgerQuery,
  RecordPaymentInput,
} from "@/shared/schemas/tenant-ledger.schema";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { requireAuth } from "../../guards/require-auth";
import { runningBalances, totals } from "./tenant-ledger.calculator";
import { ledgerAudit } from "./tenant-ledger.constants";
import { toRow, toRows, toTotals } from "./tenant-ledger.mapper";
import { ledgerCapabilities, requireLedgerScope } from "./tenant-ledger.policy";
import {
  PaymentConflict,
  findTenant,
  ledgerCurrencies,
  ledgerEntry,
  ledgerPage,
  ledgerRows,
  ledgerTotals,
  outstandingInvoices,
  recordPayment,
  type Scope,
} from "./tenant-ledger.repository";
import {
  sampleEntries,
  sampleOutstanding,
  sampleTenant,
  type SampleEntry,
} from "./tenant-ledger.sample";
import type { LedgerStatement } from "./tenant-ledger.types";

// ---- Demo mode: the same calculations over in-memory sample entries ----

function sampleCurrencies(): Currency[] {
  const counts = new Map<Currency, number>();
  for (const entry of sampleEntries)
    counts.set(entry.currency, (counts.get(entry.currency) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([currency]) => currency);
}

function sampleSelection(currency: Currency, filter: LedgerFilter) {
  const all = sampleEntries.filter((entry) => entry.currency === currency);
  const before = all.filter((entry) => filter.from && entry.date < filter.from);
  const rows = all.filter(
    (entry) =>
      (!filter.from || entry.date >= filter.from) &&
      (!filter.to || entry.date <= filter.to),
  );
  const opening = totals(0n, before).ending;
  let held = 0n;
  for (const entry of all)
    if (!filter.to || entry.date <= filter.to) {
      if (entry.type === "deposit_received") held += entry.creditMinor;
      if (entry.type === "deposit_release") held -= entry.creditMinor;
    }
  return { rows, opening, held };
}

function sampleRow(entry: SampleEntry, balance: bigint): LedgerRow {
  return {
    id: entry.id,
    date: entry.date,
    postedAt: entry.date + "T02:00:00.000Z",
    type: entry.type,
    description: entry.description,
    details: entry.details,
    reference: entry.reference,
    referenceKind: entry.referenceKind,
    currency: entry.currency,
    debitMinor: entry.debitMinor.toString(),
    creditMinor: entry.creditMinor.toString(),
    balanceMinor: balance.toString(),
    reversed: false,
  };
}

const sampleRows = (entries: SampleEntry[], start: bigint) =>
  runningBalances(start, entries).map((entry) =>
    sampleRow(entry, entry.balanceMinor),
  );

function sampleTotals(currency: Currency, filter: LedgerFilter) {
  const { rows, opening, held } = sampleSelection(currency, filter);
  const sum = totals(opening, rows);
  return toTotals(currency, {
    opening,
    debit: sum.debit,
    credit: sum.credit,
    count: rows.length,
    depositHeld: held,
  });
}

// ---- Production ----

type Resolved = { scope: Scope; currency: Currency; currencies: Currency[] };

async function resolve(
  tenantId: string,
  filter: LedgerFilter,
  permission: "invoices:read" | "payments:record" = "invoices:read",
): Promise<
  Resolved & { tenant: NonNullable<Awaited<ReturnType<typeof findTenant>>> }
> {
  const actor = await requireLedgerScope(permission, filter.propertyId);
  const scope = { tenantId, propertyIds: actor.propertyIds };
  const tenant = await findTenant(prisma, scope);
  if (!tenant) throw new AppError("NOT_FOUND");
  const currencies = await ledgerCurrencies(prisma, scope);
  const currency = filter.currency ?? currencies[0] ?? "USD";
  return { scope, tenant, currency, currencies };
}

export async function getLedgerSummary(
  tenantId: string,
  filter: LedgerFilter,
): Promise<LedgerSummary> {
  if (application.demo) {
    const currencies = sampleCurrencies();
    const currency = filter.currency ?? currencies[0];
    return {
      tenant: { ...sampleTenant, id: tenantId },
      currencies,
      totals: sampleTotals(currency, filter),
      outstanding: sampleOutstanding,
      capabilities: { recordPayment: true, notes: true },
      sample: true,
    };
  }
  const { scope, tenant, currency, currencies } = await resolve(
    tenantId,
    filter,
  );
  const [values, outstanding, capabilities] = await Promise.all([
    ledgerTotals(prisma, scope, currency, filter),
    outstandingInvoices(prisma, scope),
    ledgerCapabilities(),
  ]);
  return {
    tenant,
    currencies,
    totals: toTotals(currency, values),
    outstanding,
    capabilities,
    sample: false,
  };
}

export async function getLedgerPage(
  tenantId: string,
  query: LedgerQuery,
): Promise<LedgerPage> {
  const { page, limit, ...filter } = query;
  if (application.demo) {
    const currency = filter.currency ?? sampleCurrencies()[0];
    const { rows, opening } = sampleSelection(currency, filter);
    const skip = (page - 1) * limit;
    const carried = opening + totals(0n, rows.slice(0, skip)).ending;
    return {
      rows: sampleRows(rows.slice(skip, skip + limit), carried),
      page,
      limit,
      total: rows.length,
      sample: true,
    };
  }
  const { scope, currency } = await resolve(tenantId, filter);
  const [values, slice] = await Promise.all([
    ledgerTotals(prisma, scope, currency, filter),
    ledgerPage(prisma, scope, currency, filter, page, limit),
  ]);
  return {
    rows: toRows(slice.rows, values.opening + slice.carried),
    page,
    limit,
    total: values.count,
    sample: false,
  };
}

export async function getLedgerEntry(
  tenantId: string,
  entryId: string,
): Promise<LedgerEntryDetail> {
  if (application.demo) {
    const index = sampleEntries.findIndex((entry) => entry.id === entryId);
    if (index < 0) throw new AppError("NOT_FOUND");
    const entry = sampleEntries[index];
    const earlier = sampleEntries
      .slice(0, index)
      .filter((row) => row.currency === entry.currency);
    const previous = totals(0n, earlier).ending;
    const balance = previous + entry.debitMinor - entry.creditMinor;
    return {
      ...sampleRow(entry, balance),
      tenant: { ...sampleTenant, id: tenantId },
      previousBalanceMinor: previous.toString(),
      invoice:
        entry.referenceKind === "invoice"
          ? { id: entry.reference, number: entry.reference }
          : null,
      payment: entry.method
        ? {
            id: entry.reference,
            number: entry.reference,
            method: entry.method,
            reference: null,
            receipt: entry.reference.replace("PAY", "REC"),
          }
        : null,
      recordedBy: "Demo",
      notes: null,
      reversalOf: null,
      reversedBy: null,
    };
  }
  const actor = await requireLedgerScope("invoices:read");
  const scope = { tenantId, propertyIds: actor.propertyIds };
  const tenant = await findTenant(prisma, scope);
  const found = tenant && (await ledgerEntry(prisma, scope, entryId));
  if (!tenant || !found) throw new AppError("NOT_FOUND");
  const { entry, previous } = found;
  const balance = previous + entry.debitMinor - entry.creditMinor;
  const { notes } = await ledgerCapabilities();
  return {
    ...toRow(entry, balance),
    tenant,
    previousBalanceMinor: previous.toString(),
    invoice: entry.invoice,
    payment: entry.payment
      ? {
          id: entry.payment.id,
          number: entry.payment.number,
          method: entry.payment.method,
          reference: entry.payment.reference,
          receipt: entry.payment.receipt?.number ?? null,
        }
      : null,
    recordedBy: entry.createdBy?.name ?? entry.createdBy?.email ?? null,
    notes: notes ? (entry.payment?.notes ?? null) : null,
    reversalOf: entry.reversalOf?.reference ?? null,
    reversedBy: entry.reversedBy?.reference ?? null,
  };
}

// Every filtered row for CSV, print and PDF. The export is audited.
export async function getLedgerStatement(
  tenantId: string,
  filter: LedgerFilter,
): Promise<LedgerStatement> {
  if (application.demo) {
    const currency = filter.currency ?? sampleCurrencies()[0];
    const { rows, opening } = sampleSelection(currency, filter);
    return {
      tenant: { ...sampleTenant, id: tenantId },
      currency,
      from: filter.from,
      to: filter.to,
      totals: sampleTotals(currency, filter),
      rows: sampleRows(rows, opening),
      business: { name: sampleTenant.property!, address: null },
      preparedBy: null,
    };
  }
  const { scope, tenant, currency } = await resolve(tenantId, filter);
  const [values, records] = await Promise.all([
    ledgerTotals(prisma, scope, currency, filter),
    ledgerRows(prisma, scope, currency, filter),
  ]);
  const actor = await requireAuth();
  const property = await prisma.property.findFirst({
    where: {
      id: { in: [...scope.propertyIds] },
      name: tenant.property ?? undefined,
    },
    select: { name: true, address: true },
  });
  const user = await prisma.user.findUnique({
    where: { id: actor.userId },
    select: { name: true },
  });
  await prisma.auditLog.create({
    data: {
      userId: actor.userId,
      action: ledgerAudit.export,
      entity: "tenant",
      entityId: tenantId,
      metadata: {
        currency,
        from: filter.from ?? null,
        to: filter.to ?? null,
        rows: records.length,
      },
    },
  });
  return {
    tenant,
    currency,
    from: filter.from,
    to: filter.to,
    totals: toTotals(currency, values),
    rows: toRows(records, values.opening),
    business: {
      name: property?.name ?? tenant.property ?? systemName,
      address: property?.address ?? null,
    },
    preparedBy: user?.name ?? null,
  };
}

export async function recordTenantPayment(
  input: RecordPaymentInput,
): Promise<RecordPaymentResult> {
  if (application.demo)
    return {
      paymentId: "sample-payment",
      number: "PAY-2026-DEMO",
      receipt: "REC-2026-DEMO",
      appliedMinor: "0",
      advanceMinor: "0",
      currency: input.currency,
      duplicate: false,
    };
  const actor = await requireLedgerScope("payments:record");
  try {
    const result = await recordPayment(
      prisma,
      actor.userId,
      actor.propertyIds,
      input,
    );
    if (!result) throw new AppError("NOT_FOUND");
    return result;
  } catch (error) {
    if (error instanceof PaymentConflict) throw new AppError("CONFLICT");
    throw error;
  }
}
