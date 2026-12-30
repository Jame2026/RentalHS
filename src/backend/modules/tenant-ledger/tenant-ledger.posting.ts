import { Prisma, type PrismaClient } from "@prisma/client";
import type { Currency } from "../../../shared/types/currency.types.ts";
import type {
  LedgerDetails,
  LedgerEntryType,
} from "../../../shared/types/tenant-ledger.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import {
  itemTypes,
  reversalType,
  sourceTypes,
} from "./tenant-ledger.constants.ts";
import { parseAmount } from "./tenant-ledger.calculator.ts";

// The only code that writes tenant_ledger_entries. Each function derives
// entries from an authoritative record and inserts them with a unique
// idempotency key, so posting the same source twice adds nothing. Callers
// pass their transaction so the source and its entries commit together.

export type Db = Prisma.TransactionClient | PrismaClient;

type Entry = {
  propertyId: string;
  tenantId: string;
  contractId?: string | null;
  invoiceId?: string | null;
  paymentId?: string | null;
  depositId?: string | null;
  type: LedgerEntryType;
  transactionDate: string;
  description: string;
  details?: LedgerDetails;
  reference?: string | null;
  currency: Currency;
  debitMinor?: bigint;
  creditMinor?: bigint;
  sourceType: string;
  sourceId: string;
  sourceLineId?: string | null;
  idempotencyKey: string;
  reversalOfId?: string | null;
  createdById?: string | null;
};

const day = (value: string) => new Date(value + "T00:00:00Z");
const isoDay = (value: Date) => value.toISOString().slice(0, 10);

async function insert(db: Db, entries: Entry[]) {
  const rows = entries.filter(
    (entry) => (entry.debitMinor ?? 0n) > 0n || (entry.creditMinor ?? 0n) > 0n,
  );
  if (!rows.length) return 0;
  const { count } = await db.tenantLedgerEntry.createMany({
    data: rows.map(({ transactionDate, details, ...entry }) => ({
      ...entry,
      transactionDate: day(transactionDate),
      details: details ?? Prisma.JsonNull,
    })),
    skipDuplicates: true,
  });
  return count;
}

// Shared contracts post charges once, to the primary occupant (or, without
// one, the earliest added). Occupants never each receive the full invoice.
export async function billedTenant(db: Db, contractId: string) {
  const row = await db.contractTenant.findFirst({
    where: { contractId },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }, { tenantId: "asc" }],
    select: { tenantId: true },
  });
  return row?.tenantId ?? null;
}

async function contractProperty(db: Db, contractId: string) {
  const contract = await db.contract.findUniqueOrThrow({
    where: { id: contractId },
    select: { room: { select: { floor: { select: { propertyId: true } } } } },
  });
  return contract.room.floor.propertyId;
}

// "M1:1200-1350" -> previous and current readings when one meter billed.
function readings(snapshot: Record<string, unknown>) {
  const meters = typeof snapshot.meters === "string" ? snapshot.meters : "";
  const parts = meters.split(", ").filter(Boolean);
  if (parts.length !== 1) return {};
  const match = /:([^-]+)-(.+)$/.exec(parts[0]);
  return match ? { previous: match[1], current: match[2] } : {};
}

// Posts every invoice item: positive items as debits, discounts as credits.
// Totals are never posted, so items and the total cannot both count.
export async function postInvoice(
  db: Db,
  invoiceId: string,
  actorId: string | null,
) {
  const invoice = await db.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { items: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  });
  const tenantId = await billedTenant(db, invoice.contractId);
  if (!tenantId) return 0;
  const propertyId = await contractProperty(db, invoice.contractId);
  const period = invoice.period
    ? isoDay(invoice.period).slice(0, 7)
    : undefined;
  return insert(
    db,
    invoice.items
      .filter((item) => item.amountMinor !== 0n)
      .map((item) => {
        const snapshot = (item.snapshot ?? {}) as Record<string, unknown>;
        const utility = item.kind === "electricity" || item.kind === "water";
        return {
          propertyId,
          tenantId,
          contractId: invoice.contractId,
          invoiceId,
          type: itemTypes[item.kind] ?? "additional_charge",
          transactionDate:
            item.kind === "penalty"
              ? localDate(item.createdAt)
              : isoDay(invoice.issueDate),
          description: item.description,
          details: {
            period,
            ...(utility
              ? {
                  quantity: item.quantity.toString(),
                  unit: String(snapshot.unit ?? ""),
                  ...readings(snapshot),
                }
              : {}),
            ...(item.kind === "fee" ||
            item.kind === "charge" ||
            item.kind === "discount"
              ? { label: item.description }
              : {}),
          },
          reference: invoice.number,
          currency: invoice.currency,
          debitMinor: item.amountMinor > 0n ? item.amountMinor : 0n,
          creditMinor: item.amountMinor < 0n ? -item.amountMinor : 0n,
          sourceType: sourceTypes.invoiceItem,
          sourceId: invoiceId,
          sourceLineId: item.id,
          idempotencyKey: `invoice_item:${item.id}`,
          createdById: actorId,
        };
      }),
  );
}

// A payment credits the payer once: the part applied to invoices as a
// payment, any remainder as advance credit. Applying that advance to a later
// invoice adds no further credit.
export async function postPayment(
  db: Db,
  paymentId: string,
  actorId: string | null,
  fallbackContractId?: string,
) {
  const payment = await db.payment.findUniqueOrThrow({
    where: { id: paymentId },
    include: {
      allocations: {
        include: { invoice: { select: { contractId: true, number: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (payment.status !== "paid") return null;
  const currency = payment.currency;
  const amount = parseAmount(
    payment.amount.toFixed(currency === "USD" ? 2 : 0),
    currency,
  );
  const invoiceAllocations = payment.allocations.filter(
    (allocation) =>
      allocation.useType === "invoice" && allocation.appliedFromId === null,
  );
  let applied = 0n;
  for (const allocation of invoiceAllocations)
    applied += parseAmount(
      allocation.amount.toFixed(currency === "USD" ? 2 : 0),
      currency,
    );
  const contractId =
    payment.allocations.find((a) => a.invoice !== null)?.invoice?.contractId ??
    fallbackContractId ??
    (await latestContract(db, payment.tenantId));
  if (!contractId) return null;
  const propertyId = await contractProperty(db, contractId);
  const base = {
    propertyId,
    tenantId: payment.tenantId,
    contractId,
    paymentId,
    transactionDate: localDate(payment.paidAt ?? payment.createdAt),
    reference: payment.number ?? payment.reference,
    currency,
    sourceType: sourceTypes.payment,
    sourceId: paymentId,
    createdById: actorId,
    details: { method: payment.method },
  };
  const count = await insert(db, [
    {
      ...base,
      invoiceId:
        payment.allocations.length === 1
          ? payment.allocations[0].invoiceId
          : null,
      type: "payment",
      description: "payment",
      creditMinor: applied,
      sourceLineId: "applied",
      idempotencyKey: `payment:${paymentId}:applied`,
    },
    {
      ...base,
      type: "advance_payment",
      description: "advance",
      creditMinor: amount - applied,
      sourceLineId: "advance",
      idempotencyKey: `payment:${paymentId}:advance`,
    },
  ]);
  return count ? propertyId : null;
}

async function latestContract(db: Db, tenantId: string) {
  const row = await db.contractTenant.findFirst({
    where: { tenantId },
    orderBy: { contract: { startDate: "desc" } },
    select: { contractId: true },
  });
  return row?.contractId ?? null;
}

export type DepositEvent =
  | { kind: "required"; date: string }
  | { kind: "received"; date: string }
  | {
      kind: "release" | "refund" | "forfeit";
      date: string;
      amountMinor: bigint;
      key: string;
      // The invoice a release pays, or why the deposit was forfeited.
      invoice?: { id: string; number: string };
      reason?: string;
    };

// Deposits stay outside the rent balance: "required" and "received" net to
// zero, and the held amount is reported separately. A release moves held
// money onto the tenant account (credit). A refund pays it back and a
// forfeit keeps it (both debits), so either leaves the rent balance as it was.
export async function postDeposit(
  db: Db,
  depositId: string,
  event: DepositEvent,
  actorId: string | null,
) {
  const deposit = await db.deposit.findUniqueOrThrow({
    where: { id: depositId },
  });
  const tenantId = await billedTenant(db, deposit.contractId);
  if (!tenantId) return 0;
  const currency = deposit.currency;
  const full = parseAmount(
    deposit.amount.toFixed(currency === "USD" ? 2 : 0),
    currency,
  );
  const amount = "amountMinor" in event ? event.amountMinor : full;
  const suffix = "key" in event ? `:${event.key}` : "";
  const type: LedgerEntryType = `deposit_${event.kind}`;
  const debit = event.kind !== "received" && event.kind !== "release";
  const invoice = "invoice" in event ? event.invoice : undefined;
  const reason = "reason" in event ? event.reason : undefined;
  return insert(db, [
    {
      propertyId: await contractProperty(db, deposit.contractId),
      tenantId,
      contractId: deposit.contractId,
      depositId,
      invoiceId: invoice?.id,
      type,
      transactionDate: event.date,
      description: type,
      details: {
        ...(invoice ? { label: invoice.number } : {}),
        ...(reason ? { reason } : {}),
      },
      reference: `DEP-${depositId.slice(-6).toUpperCase()}`,
      currency,
      debitMinor: debit ? amount : 0n,
      creditMinor: debit ? 0n : amount,
      sourceType: sourceTypes.deposit,
      sourceId: depositId,
      sourceLineId: event.kind + suffix,
      idempotencyKey: `deposit:${depositId}:${event.kind}${suffix}`,
      createdById: actorId,
    },
  ]);
}

// Corrections never edit an entry: the reversal posts the same amount on the
// opposite side and links to it. An entry can be reversed only once.
export async function postReversal(
  db: Db,
  entryId: string,
  date: string,
  reason: string,
  actorId: string | null,
) {
  const entry = await db.tenantLedgerEntry.findUniqueOrThrow({
    where: { id: entryId },
  });
  if (entry.reversalOfId) throw new RangeError("a reversal cannot be reversed");
  return insert(db, [
    {
      propertyId: entry.propertyId,
      tenantId: entry.tenantId,
      contractId: entry.contractId,
      invoiceId: entry.invoiceId,
      paymentId: entry.paymentId,
      depositId: entry.depositId,
      type: reversalType(entry.type),
      transactionDate: date,
      description: entry.description,
      details: { ...((entry.details ?? {}) as LedgerDetails), reason },
      reference: entry.reference,
      currency: entry.currency,
      debitMinor: entry.creditMinor,
      creditMinor: entry.debitMinor,
      sourceType: sourceTypes.reversal,
      sourceId: entry.id,
      idempotencyKey: `reversal:${entry.id}`,
      reversalOfId: entry.id,
      createdById: actorId,
    },
  ]);
}
