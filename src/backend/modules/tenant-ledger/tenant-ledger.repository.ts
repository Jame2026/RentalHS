import { Prisma, type PrismaClient } from "@prisma/client";
import type { Currency } from "../../../shared/types/currency.types.ts";
import type {
  LedgerEntryType,
  LedgerTenant,
  OutstandingInvoice,
  RecordPaymentResult,
} from "../../../shared/types/tenant-ledger.types.ts";
import type {
  LedgerFilter,
  RecordPaymentInput,
} from "../../../shared/schemas/tenant-ledger.schema.ts";
import { logActivity } from "../audit-logs/activity.service.ts";
import { nextNumber } from "../document-numbers/document-number.repository.ts";
import {
  allocate,
  decimalString,
  parseAmount,
} from "./tenant-ledger.calculator.ts";
import { ledgerAudit } from "./tenant-ledger.constants.ts";
import { postPayment, type Db } from "./tenant-ledger.posting.ts";

// Every query here is limited to the given tenant and property IDs. Callers
// resolve those IDs from the signed-in user's memberships first.

export type Scope = { tenantId: string; propertyIds: readonly string[] };

const day = (value: string) => new Date(value + "T00:00:00Z");
const isoDay = (value: Date) => value.toISOString().slice(0, 10);
const order = [
  { transactionDate: "asc" },
  { postingSequence: "asc" },
  { id: "asc" },
] as const satisfies Prisma.TenantLedgerEntryOrderByWithRelationInput[];

function base(
  scope: Scope,
  currency: Currency,
  filter: Pick<LedgerFilter, "propertyId" | "contractId">,
): Prisma.TenantLedgerEntryWhereInput {
  return {
    tenantId: scope.tenantId,
    currency,
    propertyId: { in: [...scope.propertyIds] },
    ...(filter.contractId ? { contractId: filter.contractId } : {}),
  };
}

function range(filter: LedgerFilter): Prisma.TenantLedgerEntryWhereInput {
  if (!filter.from && !filter.to) return {};
  return {
    transactionDate: {
      ...(filter.from ? { gte: day(filter.from) } : {}),
      ...(filter.to ? { lte: day(filter.to) } : {}),
    },
  };
}

async function sum(
  db: Db,
  where: Prisma.TenantLedgerEntryWhereInput,
  take?: number,
) {
  const result = await db.tenantLedgerEntry.aggregate({
    where,
    ...(take === undefined ? {} : { orderBy: order, take }),
    _sum: { debitMinor: true, creditMinor: true },
    _count: { _all: true },
  });
  const debit = result._sum.debitMinor ?? 0n;
  const credit = result._sum.creditMinor ?? 0n;
  return { debit, credit, net: debit - credit, count: result._count._all };
}

// The tenant, if any contract or ledger entry places them in the scope.
export async function findTenant(
  db: Db,
  scope: Scope,
): Promise<LedgerTenant | null> {
  const inScope = {
    room: { floor: { propertyId: { in: [...scope.propertyIds] } } },
  };
  const tenant = await db.tenant.findFirst({
    where: {
      id: scope.tenantId,
      OR: [
        { contracts: { some: { contract: inScope } } },
        { ledger: { some: { propertyId: { in: [...scope.propertyIds] } } } },
      ],
    },
    include: {
      contracts: {
        where: { contract: inScope },
        orderBy: { contract: { startDate: "desc" } },
        take: 1,
        include: {
          contract: {
            include: {
              room: { include: { floor: { include: { property: true } } } },
            },
          },
        },
      },
    },
  });
  if (!tenant) return null;
  const contract = tenant.contracts[0]?.contract;
  return {
    id: tenant.id,
    code: tenant.number ?? "",
    name: tenant.name,
    property: contract?.room.floor.property.name ?? null,
    room: contract?.room.unit ?? null,
    contract: contract?.number ?? null,
    status: contract?.status === "active" ? "active" : "former",
  };
}

export async function ledgerCurrencies(
  db: Db,
  scope: Scope,
): Promise<Currency[]> {
  const rows = await db.tenantLedgerEntry.groupBy({
    by: ["currency"],
    where: {
      tenantId: scope.tenantId,
      propertyId: { in: [...scope.propertyIds] },
    },
    _count: { _all: true },
    orderBy: { currency: "desc" },
  });
  return rows
    .sort(
      (a, b) =>
        b._count._all - a._count._all || a.currency.localeCompare(b.currency),
    )
    .map((row) => row.currency);
}

// Opening = everything before "from"; totals cover the range; the ending
// balance follows from both, so no stored balance can drift.
export async function ledgerTotals(
  db: Db,
  scope: Scope,
  currency: Currency,
  filter: LedgerFilter,
) {
  const where = base(scope, currency, filter);
  const opening = filter.from
    ? (await sum(db, { ...where, transactionDate: { lt: day(filter.from) } }))
        .net
    : 0n;
  const inRange = await sum(db, { ...where, ...range(filter) });
  return {
    opening,
    debit: inRange.debit,
    credit: inRange.credit,
    count: inRange.count,
    depositHeld: await depositHeld(db, where, filter.to),
  };
}

// Held deposit: receipts less releases, net of any reversals, to "to".
async function depositHeld(
  db: Db,
  where: Prisma.TenantLedgerEntryWhereInput,
  to?: string,
) {
  const entries = await db.tenantLedgerEntry.findMany({
    where: {
      ...where,
      depositId: { not: null },
      ...(to ? { transactionDate: { lte: day(to) } } : {}),
    },
    select: {
      type: true,
      creditMinor: true,
      debitMinor: true,
      reversalOf: { select: { type: true } },
    },
  });
  let held = 0n;
  for (const entry of entries) {
    const type: LedgerEntryType = entry.reversalOf?.type ?? entry.type;
    const sign = entry.reversalOf ? -1n : 1n;
    const amount = entry.creditMinor + entry.debitMinor;
    if (type === "deposit_received") held += sign * amount;
    if (type === "deposit_release") held -= sign * amount;
  }
  return held;
}

const rowSelect = {
  id: true,
  type: true,
  transactionDate: true,
  postingSequence: true,
  createdAt: true,
  description: true,
  details: true,
  reference: true,
  currency: true,
  debitMinor: true,
  creditMinor: true,
  invoiceId: true,
  paymentId: true,
  depositId: true,
  reversalOfId: true,
  reversedBy: { select: { id: true } },
} as const satisfies Prisma.TenantLedgerEntrySelect;

export type EntryRecord = Prisma.TenantLedgerEntryGetPayload<{
  select: typeof rowSelect;
}>;

// One page of rows plus the balance carried into its first row: the opening
// balance and every earlier row in the range, so pages never restart at zero.
export async function ledgerPage(
  db: Db,
  scope: Scope,
  currency: Currency,
  filter: LedgerFilter,
  page: number,
  limit: number,
) {
  const where = { ...base(scope, currency, filter), ...range(filter) };
  const skip = (page - 1) * limit;
  const [rows, before] = await Promise.all([
    db.tenantLedgerEntry.findMany({
      where,
      orderBy: order,
      skip,
      take: limit,
      select: rowSelect,
    }),
    skip ? sum(db, where, skip) : Promise.resolve({ net: 0n }),
  ]);
  return { rows, carried: before.net };
}

export function ledgerRows(
  db: Db,
  scope: Scope,
  currency: Currency,
  filter: LedgerFilter,
) {
  return db.tenantLedgerEntry.findMany({
    where: { ...base(scope, currency, filter), ...range(filter) },
    orderBy: order,
    select: rowSelect,
  });
}

export async function ledgerEntry(db: Db, scope: Scope, entryId: string) {
  const entry = await db.tenantLedgerEntry.findFirst({
    where: {
      id: entryId,
      tenantId: scope.tenantId,
      propertyId: { in: [...scope.propertyIds] },
    },
    select: {
      ...rowSelect,
      invoice: { select: { id: true, number: true } },
      payment: {
        select: {
          id: true,
          number: true,
          method: true,
          reference: true,
          notes: true,
          receipt: { select: { number: true } },
        },
      },
      createdBy: { select: { name: true, email: true } },
      reversalOf: { select: { id: true, reference: true } },
      reversedBy: { select: { id: true, reference: true } },
    },
  });
  if (!entry) return null;
  const date = entry.transactionDate;
  const before = await sum(db, {
    ...base(scope, entry.currency, {}),
    OR: [
      { transactionDate: { lt: date } },
      { transactionDate: date, postingSequence: { lt: entry.postingSequence } },
      {
        transactionDate: date,
        postingSequence: entry.postingSequence,
        id: { lt: entry.id },
      },
    ],
  });
  return { entry, previous: before.net };
}

// Issued invoices on the tenant's contracts with an unpaid amount.
export async function outstandingInvoices(
  db: Db,
  scope: Scope,
  currency?: Currency,
): Promise<OutstandingInvoice[]> {
  const invoices = await db.invoice.findMany({
    where: {
      status: "issued",
      ...(currency ? { currency } : {}),
      contract: {
        tenants: { some: { tenantId: scope.tenantId } },
        room: { floor: { propertyId: { in: [...scope.propertyIds] } } },
      },
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    include: {
      allocations: {
        where: { payment: { status: "paid" } },
        select: { amount: true },
      },
    },
  });
  return invoices
    .map((invoice) => {
      const paid = invoice.allocations.reduce(
        (total, allocation) =>
          total + minorOf(allocation.amount, invoice.currency),
        0n,
      );
      return {
        id: invoice.id,
        number: invoice.number,
        dueDate: isoDay(invoice.dueDate),
        currency: invoice.currency,
        dueMinor: (invoice.totalMinor - paid).toString(),
      };
    })
    .filter((invoice) => BigInt(invoice.dueMinor) > 0n);
}

export const minorOf = (amount: Prisma.Decimal, currency: Currency) =>
  parseAmount(amount.toFixed(currency === "USD" ? 2 : 0), currency);

function isUniqueViolation(error: unknown, field?: string) {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  )
    return false;
  if (!field) return true;
  const target = error.meta?.target;
  return Array.isArray(target)
    ? target.includes(field)
    : String(target ?? "").includes(field);
}

export class PaymentConflict extends Error {}

async function existingPayment(
  db: Db,
  requestKey: string,
): Promise<RecordPaymentResult | null> {
  const payment = await db.payment.findUnique({
    where: { requestKey },
    include: { receipt: true, ledger: true },
  });
  if (!payment) return null;
  const sumOf = (type: string) =>
    payment.ledger
      .filter((entry) => entry.type === type)
      .reduce((total, entry) => total + entry.creditMinor, 0n);
  return {
    paymentId: payment.id,
    number: payment.number ?? "",
    receipt: payment.receipt?.number ?? "",
    appliedMinor: sumOf("payment").toString(),
    advanceMinor: sumOf("advance_payment").toString(),
    currency: payment.currency,
    duplicate: true,
  };
}

// The work of recordPayment inside the caller's transaction, so a payment can
// commit together with other records.
export async function recordPaymentIn(
  tx: Prisma.TransactionClient,
  actorId: string | null,
  propertyIds: readonly string[],
  input: RecordPaymentInput,
  // What was handed over when it was not the invoice currency.
  received?: { minor: bigint; currency: Currency; rate: string },
): Promise<RecordPaymentResult | null> {
  const amount = parseAmount(input.amount, input.currency);
  const scope = { tenantId: input.tenantId, propertyIds };
  const contract = await tx.contractTenant.findFirst({
    where: {
      tenantId: input.tenantId,
      contract: {
        room: { floor: { propertyId: { in: [...propertyIds] } } },
      },
    },
    orderBy: { contract: { startDate: "desc" } },
    select: { contractId: true },
  });
  if (!contract) return null;
  const locked = await tx.$queryRaw<{ id: string }[]>`
 SELECT i.id FROM invoices i
 JOIN contracts c ON c.id=i.contract_id JOIN rooms r ON r.id=c.room_id JOIN floors f ON f.id=r.floor_id
 WHERE i.status='issued' AND i.currency=${input.currency}::"Currency"
   AND f.property_id = ANY(${[...propertyIds]}::text[])
   AND i.contract_id IN (SELECT contract_id FROM contract_tenants WHERE tenant_id=${input.tenantId})
 ORDER BY i.due_date, i.id
 FOR UPDATE OF i`;
  const lockedIds = new Set(locked.map((row) => row.id));
  if (input.invoiceIds?.some((id) => !lockedIds.has(id)))
    throw new PaymentConflict();
  const open = (await outstandingInvoices(tx, scope, input.currency)).filter(
    (invoice) =>
      lockedIds.has(invoice.id) &&
      (!input.invoiceIds || input.invoiceIds.includes(invoice.id)),
  );
  const { applied, advance } = allocate(
    amount,
    open.map((invoice) => ({
      id: invoice.id,
      dueMinor: BigInt(invoice.dueMinor),
    })),
  );
  const year = input.date.slice(0, 4);
  const { organizationId, number } = await nextNumber(
    tx,
    "payment",
    contract.contractId,
    year,
  );
  const { number: receiptNumber } = await nextNumber(
    tx,
    "receipt",
    contract.contractId,
    year,
  );
  const payment = await tx.payment.create({
    data: {
      tenantId: input.tenantId,
      organizationId,
      number,
      amount: decimalString(amount, input.currency),
      currency: input.currency,
      status: "paid",
      method: input.method,
      reference: input.reference || null,
      notes: input.notes || null,
      requestKey: input.requestKey,
      recordedById: actorId,
      receivedMinor: received?.minor,
      receivedCurrency: received?.currency,
      exchangeRate: received?.rate,
      paidAt: new Date(input.date + "T12:00:00+07:00"),
    },
  });
  for (const part of applied) {
    await tx.paymentAllocation.create({
      data: {
        paymentId: payment.id,
        useType: "invoice",
        invoiceId: part.id,
        amount: decimalString(part.amountMinor, input.currency),
      },
    });
    const invoice = open.find((row) => row.id === part.id)!;
    if (BigInt(invoice.dueMinor) === part.amountMinor)
      await tx.invoice.update({
        where: { id: part.id },
        data: { status: "paid" },
      });
  }
  if (advance > 0n) {
    await tx.paymentAllocation.create({
      data: {
        paymentId: payment.id,
        useType: "advance_payment",
        amount: decimalString(advance, input.currency),
      },
    });
  }
  await tx.receipt.create({
    data: { paymentId: payment.id, number: receiptNumber },
  });
  const propertyId = await postPayment(tx, payment.id, actorId, contract.contractId);
  if (propertyId)
    await logActivity(tx, {
      actorId,
      action: "payment.create",
      propertyId,
      recordId: payment.id,
      after: {
        amount: payment.amount,
        currency: payment.currency,
        method: payment.method,
        status: payment.status,
        exchangeRate: payment.exchangeRate,
      },
      messageValues: {
        paymentNumber: number,
        receiptNumber,
        currency: payment.currency,
        amountMinor: amount,
      },
    });
  const appliedMinor = amount - advance;
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action: ledgerAudit.payment,
      entity: "payment",
      entityId: payment.id,
      metadata: {
        number,
        tenantId: input.tenantId,
        currency: input.currency,
        amountMinor: amount.toString(),
        ...(received
          ? {
              receivedMinor: received.minor.toString(),
              receivedCurrency: received.currency,
              exchangeRate: received.rate,
            }
          : {}),
        appliedMinor: appliedMinor.toString(),
        advanceMinor: advance.toString(),
        invoices: applied.map((part) => part.id),
      },
    },
  });
  return {
    paymentId: payment.id,
    number,
    receipt: receiptNumber,
    appliedMinor: appliedMinor.toString(),
    advanceMinor: advance.toString(),
    currency: input.currency,
    duplicate: false,
  };
}

// Records a confirmed payment in one transaction: allocates it to unpaid
// invoices oldest first (locked against concurrent payments), issues a
// receipt, posts the ledger credit once and writes the audit event. A
// resubmitted form (same request key) returns the first payment.
export async function recordPayment(
  db: PrismaClient,
  actorId: string | null,
  propertyIds: readonly string[],
  input: RecordPaymentInput,
): Promise<RecordPaymentResult | null> {
  const previous = await existingPayment(db, input.requestKey);
  if (previous) return previous;
  try {
    return await db.$transaction((tx) =>
      recordPaymentIn(tx, actorId, propertyIds, input),
    );
  } catch (error) {
    if (isUniqueViolation(error, "request_key")) {
      const first = await existingPayment(db, input.requestKey);
      if (first) return first;
    }
    if (isUniqueViolation(error, "reference")) throw new PaymentConflict();
    throw error;
  }
}

// Compares ledger postings with their sources: each invoice's items, and
// each paid payment's amount. Returns the records that disagree.
export async function reconcile(db: Db, scope: Scope) {
  const where = {
    tenantId: scope.tenantId,
    propertyId: { in: [...scope.propertyIds] },
  };
  const posted = await db.tenantLedgerEntry.groupBy({
    by: ["sourceType", "sourceId"],
    where: { ...where, reversalOfId: null, reversedBy: { is: null } },
    _sum: { debitMinor: true, creditMinor: true },
  });
  const mismatches: {
    source: string;
    id: string;
    expected: string;
    posted: string;
  }[] = [];
  for (const row of posted) {
    const net = (row._sum.debitMinor ?? 0n) - (row._sum.creditMinor ?? 0n);
    if (row.sourceType === "invoice_item") {
      const items = await db.invoiceItem.aggregate({
        where: { invoiceId: row.sourceId },
        _sum: { amountMinor: true },
      });
      const expected = items._sum.amountMinor ?? 0n;
      if (expected !== net)
        mismatches.push({
          source: "invoice",
          id: row.sourceId,
          expected: expected.toString(),
          posted: net.toString(),
        });
    }
    if (row.sourceType === "payment") {
      const payment = await db.payment.findUniqueOrThrow({
        where: { id: row.sourceId },
      });
      const expected = -minorOf(payment.amount, payment.currency);
      if (expected !== net)
        mismatches.push({
          source: "payment",
          id: row.sourceId,
          expected: expected.toString(),
          posted: net.toString(),
        });
    }
  }
  return mismatches;
}
