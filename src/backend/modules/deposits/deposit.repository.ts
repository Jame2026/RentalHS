import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  DepositQuery,
  DepositReasonInput,
  DepositSettlement,
  RecordDepositInput,
} from "../../../shared/schemas/deposit.schema.ts";
import type { Currency } from "../../../shared/types/currency.types.ts";
import type {
  DepositActionResult,
  DepositContract,
  DepositDetail,
  DepositRow,
  DepositStatus,
  DepositSummary,
} from "../../../shared/types/deposit.types.ts";
import type { OutstandingInvoice } from "../../../shared/types/tenant-ledger.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { logActivity } from "../audit-logs/activity.service.ts";
import { nextNumber } from "../document-numbers/document-number.repository.ts";
import { AppError } from "../../errors/app-error.ts";
import { asDate, dayOf } from "../billing/billing.repository.ts";
import {
  decimalString,
  parseAmount,
} from "../tenant-ledger/tenant-ledger.calculator.ts";
import {
  billedTenant,
  postDeposit,
  postReversal,
} from "../tenant-ledger/tenant-ledger.posting.ts";
import { minorOf } from "../tenant-ledger/tenant-ledger.repository.ts";
import { depositStatus, depositTotals } from "./deposit.calculator.ts";

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaClient;
export type DepositActor = {
  userId: string | null;
  propertyIds: readonly string[];
  // Rolled back afterwards, so no payment number is used up.
  preview?: boolean;
};

const inScope = (propertyIds: readonly string[]) => ({
  room: { floor: { propertyId: { in: [...propertyIds] } } },
});
const noon = (day: string) => new Date(day + "T12:00:00+07:00");
const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

// "12.50" for riel, or any amount the currency cannot hold, is a bad request.
function minorAmount(amount: string, currency: Currency) {
  try {
    return parseAmount(amount, currency);
  } catch {
    throw new AppError("INVALID_INPUT");
  }
}

// ---------------------------------------------------------------- reading

// One row per deposit in scope with its settled totals net of reversals.
// Mirrors depositTotals and depositStatus so PostgreSQL can filter and page.
function balances(propertyIds: readonly string[]) {
  const net = (type: string) =>
    Prisma.sql`COALESCE(SUM(CASE WHEN t.reversal_of_id IS NULL THEN t.amount_minor ELSE -t.amount_minor END) FILTER (WHERE t.type = ${type}::"DepositTransactionType"), 0)::bigint`;
  return Prisma.sql`
 SELECT b.*, CASE WHEN b.voided > 0 THEN 'voided'
   WHEN b.remaining = 0 THEN 'settled'
   WHEN b.remaining = b.amount THEN 'held'
   ELSE 'partially_settled' END AS status
 FROM (
  SELECT d.id, d.contract_id, d.currency::text AS currency, d.received_at,
   c.number AS contract_number, c.start_date, r.unit, p.name AS property,
   m.amount, s.applied, s.refunded, s.forfeited, s.voided,
   m.amount - s.applied - s.refunded - s.forfeited - s.voided AS remaining
  FROM deposits d
  JOIN contracts c ON c.id = d.contract_id
  JOIN rooms r ON r.id = c.room_id
  JOIN floors f ON f.id = r.floor_id
  JOIN properties p ON p.id = f.property_id
  CROSS JOIN LATERAL (SELECT (d.amount * CASE WHEN d.currency = 'USD' THEN 100 ELSE 1 END)::bigint AS amount) m
  CROSS JOIN LATERAL (
   SELECT ${net("applied")} AS applied, ${net("refunded")} AS refunded,
    ${net("forfeited")} AS forfeited, ${net("voided")} AS voided
   FROM deposit_transactions t WHERE t.deposit_id = d.id) s
  WHERE f.property_id = ANY(${[...propertyIds]}::text[])
 ) b`;
}

type BalanceRecord = {
  id: string;
  contract_id: string;
  contract_number: string;
  currency: Currency;
  received_at: Date;
  start_date: Date;
  unit: string;
  property: string;
  amount: bigint;
  applied: bigint;
  refunded: bigint;
  forfeited: bigint;
  remaining: bigint;
  status: DepositStatus;
  tenant_id: string | null;
  tenant: string | null;
};

const toRow = (row: BalanceRecord): DepositRow => ({
  id: row.id,
  tenantId: row.tenant_id ?? "",
  tenant: row.tenant ?? "",
  contractId: row.contract_id,
  contract: row.contract_number,
  property: row.property,
  room: row.unit,
  receivedOn: localDate(row.received_at),
  currency: row.currency,
  amountMinor: row.amount.toString(),
  appliedMinor: row.applied.toString(),
  refundedMinor: row.refunded.toString(),
  forfeitedMinor: row.forfeited.toString(),
  remainingMinor: row.remaining.toString(),
  status: row.status,
});

// The primary occupant, chosen the same way as billedTenant.
const withTenant = (propertyIds: readonly string[]) => Prisma.sql`
 FROM (${balances(propertyIds)}) x
 LEFT JOIN LATERAL (
  SELECT n.id, n.name, n.name_km, n.phone FROM contract_tenants ct
  JOIN tenants n ON n.id = ct.tenant_id
  WHERE ct.contract_id = x.contract_id
  ORDER BY ct.is_primary DESC, ct.created_at, ct.tenant_id LIMIT 1) n ON true`;

export async function listDeposits(
  db: Db,
  propertyIds: readonly string[],
  { q, status, page, limit }: DepositQuery,
): Promise<{ rows: DepositRow[]; total: number }> {
  const conditions = [Prisma.sql`true`];
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(
      Prisma.sql`(n.name ILIKE ${pattern} OR n.name_km ILIKE ${pattern} OR n.phone ILIKE ${pattern})`,
    );
  }
  if (status) conditions.push(Prisma.sql`x.status = ${status}`);
  const source = Prisma.sql`${withTenant(propertyIds)} WHERE ${Prisma.join(conditions, " AND ")}`;
  const [{ total }] = await db.$queryRaw<{ total: bigint }[]>`
 SELECT COUNT(*) AS total ${source}`;
  const rows = await db.$queryRaw<BalanceRecord[]>`
 SELECT x.*, n.id AS tenant_id, n.name AS tenant ${source}
 ORDER BY x.received_at DESC, x.id DESC
 LIMIT ${limit} OFFSET ${(page - 1) * limit}`;
  return { rows: rows.map(toRow), total: Number(total) };
}

// Totals of every deposit in scope, whatever the table shows. Currencies stay
// apart. Voided deposits have nothing remaining and no settled amounts.
export async function depositSummary(
  db: Db,
  propertyIds: readonly string[],
): Promise<DepositSummary> {
  const rows = await db.$queryRaw<
    Record<"currency" | "held" | "applied" | "refunded" | "forfeited", string>[]
  >`
 SELECT x.currency, SUM(x.remaining)::text AS held, SUM(x.applied)::text AS applied,
  SUM(x.refunded)::text AS refunded, SUM(x.forfeited)::text AS forfeited
 FROM (${balances(propertyIds)}) x GROUP BY x.currency`;
  const pick = (key: keyof DepositSummary) =>
    Object.fromEntries(rows.map((row) => [row.currency, row[key]]));
  return {
    held: pick("held"),
    applied: pick("applied"),
    refunded: pick("refunded"),
    forfeited: pick("forfeited"),
  };
}

export async function activeContracts(
  db: Db,
  propertyIds: readonly string[],
): Promise<DepositContract[]> {
  const rows = await db.contract.findMany({
    where: { status: "active", ...inScope(propertyIds) },
    orderBy: [{ room: { unit: "asc" } }, { startDate: "desc" }],
    select: {
      id: true,
      number: true,
      startDate: true,
      currency: true,
      tenants: {
        orderBy: [
          { isPrimary: "desc" },
          { createdAt: "asc" },
          { tenantId: "asc" },
        ],
        take: 1,
        select: { tenant: { select: { name: true } } },
      },
      room: {
        select: {
          unit: true,
          floor: { select: { property: { select: { name: true } } } },
        },
      },
    },
  });
  // The ledger needs someone to owe the deposit to.
  return rows
    .filter((row) => row.tenants.length)
    .map((row) => ({
      id: row.id,
      reference: row.number,
      tenant: row.tenants[0].tenant.name,
      property: row.room.floor.property.name,
      room: row.room.unit,
      currency: row.currency,
    }));
}

// The contract and those it renewed. A deposit follows a renewal, and may
// still pay what is owed from before.
export async function contractChain(db: Db, contractId: string) {
  const rows = await db.$queryRaw<{ id: string }[]>`
 WITH RECURSIVE chain AS (
  SELECT id, renewed_from_id FROM contracts WHERE id = ${contractId}
  UNION SELECT c.id, c.renewed_from_id FROM contracts c JOIN chain ON c.id = chain.renewed_from_id)
 SELECT id FROM chain`;
  return rows.map((row) => row.id);
}

export async function unpaidInvoices(
  db: Db,
  contractId: string,
  currency: Currency,
  id?: string,
): Promise<OutstandingInvoice[]> {
  const invoices = await db.invoice.findMany({
    where: {
      contractId: { in: await contractChain(db, contractId) },
      currency,
      status: "issued",
      ...(id ? { id } : {}),
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    select: {
      id: true,
      number: true,
      dueDate: true,
      totalMinor: true,
      allocations: {
        where: { payment: { status: "paid" } },
        select: { amount: true },
      },
    },
  });
  return invoices
    .map((invoice) => ({
      id: invoice.id,
      number: invoice.number,
      dueDate: dayOf(invoice.dueDate),
      currency,
      dueMinor: invoice.allocations
        .reduce(
          (due, { amount }) => due - minorOf(amount, currency),
          invoice.totalMinor,
        )
        .toString(),
    }))
    .filter((invoice) => BigInt(invoice.dueMinor) > 0n);
}

export async function depositDetail(
  db: Db,
  propertyIds: readonly string[],
  id: string,
): Promise<Omit<DepositDetail, "canManage" | "sample"> | null> {
  const [row] = await db.$queryRaw<BalanceRecord[]>`
 SELECT x.*, n.id AS tenant_id, n.name AS tenant ${withTenant(propertyIds)}
 WHERE x.id = ${id}`;
  if (!row) return null;
  const by = { select: { name: true, email: true } };
  const deposit = await db.deposit.findUniqueOrThrow({
    where: { id },
    select: {
      method: true,
      reference: true,
      notes: true,
      createdBy: by,
      transactions: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: {
          createdBy: by,
          invoice: { select: { number: true } },
          payment: { select: { number: true } },
          reversedBy: { select: { id: true } },
        },
      },
    },
  });
  const person = (user: { name: string | null; email: string | null } | null) =>
    user?.name ?? user?.email ?? null;
  return {
    ...toRow(row),
    method: deposit.method,
    reference: deposit.reference,
    notes: deposit.notes,
    recordedBy: person(deposit.createdBy),
    transactions: deposit.transactions.map((item) => ({
      id: item.id,
      type: item.type,
      date: dayOf(item.transactionDate),
      amountMinor: item.amountMinor.toString(),
      invoice: item.invoice?.number ?? null,
      payment: item.payment?.number ?? null,
      method: item.method,
      reference: item.reference,
      reason: item.reason,
      recordedBy: person(item.createdBy),
      reversalOf: item.reversalOfId,
      reversed: !!item.reversedBy,
    })),
    invoices: await unpaidInvoices(db, row.contract_id, row.currency),
  };
}

// ---------------------------------------------------------------- writing

const result = (
  depositId: string,
  transactionId: string | null,
  duplicate = false,
): DepositActionResult => ({
  depositId,
  transactionId,
  duplicate,
  sample: false,
});

const audit = (
  tx: Tx,
  actor: DepositActor,
  action: string,
  depositId: string,
  metadata: Prisma.InputJsonObject,
) =>
  tx.auditLog.create({
    data: {
      userId: actor.userId,
      action,
      entity: "deposit",
      entityId: depositId,
      metadata,
    },
  });

// Records money received and held. The ledger notes it apart from rent.
export async function recordDeposit(
  db: PrismaClient,
  actor: DepositActor,
  input: RecordDepositInput,
  today = localDate(),
): Promise<DepositActionResult> {
  const previous = async () => {
    const deposit = await db.deposit.findUnique({
      where: { requestKey: input.requestKey },
      select: { id: true, contractId: true, amount: true, currency: true },
    });
    if (!deposit) return null;
    if (
      deposit.contractId !== input.contractId ||
      minorOf(deposit.amount, deposit.currency) !==
        minorAmount(input.amount, deposit.currency)
    )
      throw new AppError("CONFLICT");
    return result(deposit.id, null, true);
  };
  if (input.date > today) throw new AppError("INVALID_INPUT");
  const contract = await db.contract.findFirst({
    where: { id: input.contractId, ...inScope(actor.propertyIds) },
    select: {
      id: true,
      status: true,
      currency: true,
      room: { select: { floor: { select: { propertyId: true } } } },
    },
  });
  if (!contract) throw new AppError("NOT_FOUND");
  const saved = await previous();
  if (saved) return saved;
  if (contract.status !== "active" || !(await billedTenant(db, contract.id)))
    throw new AppError("CONFLICT");
  const { currency } = contract;
  const amountMinor = minorAmount(input.amount, currency);
  try {
    return await db.$transaction(async (tx) => {
      const deposit = await tx.deposit.create({
        data: {
          contractId: contract.id,
          amount: decimalString(amountMinor, currency),
          currency,
          receivedAt: noon(input.date),
          method: input.method,
          reference: input.reference || null,
          notes: input.notes || null,
          requestKey: input.requestKey,
          createdById: actor.userId,
        },
      });
      for (const kind of ["required", "received"] as const)
        await postDeposit(
          tx,
          deposit.id,
          { kind, date: input.date },
          actor.userId,
        );
      await audit(tx, actor, "deposit.record", deposit.id, {
        contractId: contract.id,
        currency,
        amountMinor: amountMinor.toString(),
      });
      await logActivity(tx, {
        actorId: actor.userId,
        action: "deposit.create",
        propertyId: contract.room.floor.propertyId,
        recordId: deposit.id,
        after: { amountMinor, currency, receivedAt: deposit.receivedAt },
        messageValues: { currency, amountMinor },
      });
      return result(deposit.id, null);
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const first = await previous();
    if (first) return first;
    throw new AppError("CONFLICT");
  }
}

// Locks the deposit, so settlements of one deposit run one after another and
// each sees what the previous one left. Lock order is deposit, then invoice.
async function lockDeposit(tx: Tx, actor: DepositActor, id: string) {
  const [locked] = await tx.$queryRaw<{ propertyId: string }[]>`
 SELECT f.property_id AS "propertyId" FROM deposits d JOIN contracts c ON c.id = d.contract_id
 JOIN rooms r ON r.id = c.room_id JOIN floors f ON f.id = r.floor_id
 WHERE d.id = ${id} AND f.property_id = ANY(${[...actor.propertyIds]}::text[])
 FOR UPDATE OF d`;
  if (!locked) throw new AppError("NOT_FOUND");
  const deposit = await tx.deposit.findUniqueOrThrow({
    where: { id },
    include: { transactions: true },
  });
  const amount = minorOf(deposit.amount, deposit.currency);
  const totals = depositTotals(amount, deposit.transactions);
  return {
    ...deposit,
    propertyId: locked.propertyId,
    amountMinor: amount,
    totals,
    status: depositStatus(amount, totals),
  };
}

// Pays part of an invoice out of the deposit. The payment has no receipt and
// no ledger credit of its own: the deposit release credits the tenant once.
async function payInvoice(
  tx: Tx,
  actor: DepositActor,
  contractId: string,
  currency: Currency,
  amountMinor: bigint,
  { invoiceId, date }: { invoiceId: string; date: string },
) {
  const locked = await tx.$queryRaw<{ id: string }[]>`
 SELECT id FROM invoices WHERE id = ${invoiceId}
  AND contract_id = ANY(${await contractChain(tx, contractId)}::text[]) FOR UPDATE`;
  if (!locked.length) throw new AppError("NOT_FOUND");
  const [invoice] = await unpaidInvoices(tx, contractId, currency, invoiceId);
  if (!invoice || amountMinor > BigInt(invoice.dueMinor))
    throw new AppError("CONFLICT");
  const tenantId = await billedTenant(tx, contractId);
  if (!tenantId) throw new AppError("CONFLICT");
  const numbered = actor.preview
    ? {}
    : await nextNumber(tx, "payment", contractId, date.slice(0, 4));
  const amount = decimalString(amountMinor, currency);
  const payment = await tx.payment.create({
    data: {
      tenantId,
      ...numbered,
      amount,
      currency,
      status: "paid",
      method: "security_deposit",
      recordedById: actor.userId,
      paidAt: noon(date),
      allocations: { create: { invoiceId, amount } },
    },
  });
  if (amountMinor === BigInt(invoice.dueMinor))
    await tx.invoice.update({
      where: { id: invoiceId },
      data: { status: "paid" },
    });
  return {
    paymentId: payment.id,
    invoice: { id: invoiceId, number: invoice.number },
  };
}

// A second request with a used key returns the first result when it asks for
// the same thing.
async function retryOf(
  db: Db,
  depositId: string,
  requestKey: string,
  matches: (transaction: {
    type: string;
    amountMinor: bigint;
    invoiceId: string | null;
    reversalOfId: string | null;
  }) => boolean,
) {
  const first = await db.depositTransaction.findUnique({
    where: { requestKey },
  });
  if (!first) return null;
  if (first.depositId !== depositId || !matches(first))
    throw new AppError("CONFLICT");
  return result(depositId, first.id, true);
}

async function guarded(run: () => Promise<DepositActionResult>) {
  try {
    return await run();
  } catch (error) {
    // The key was used at the same moment for another deposit.
    if (isUniqueViolation(error)) throw new AppError("CONFLICT");
    throw error;
  }
}

// Applies, refunds, forfeits or voids. Everything commits together or not at
// all: the transaction, the invoice payment, the ledger and the audit event.
export function settleDeposit(
  db: PrismaClient,
  actor: DepositActor,
  depositId: string,
  input: DepositSettlement,
  today = localDate(),
): Promise<DepositActionResult> {
  return guarded(() =>
    db.$transaction((tx) =>
      settleDepositIn(tx, actor, depositId, input, today),
    ),
  );
}

// The work of settleDeposit inside the caller's transaction, so a contract's
// deposits can be settled together with its checkout.
export async function settleDepositIn(
  tx: Tx,
  actor: DepositActor,
  depositId: string,
  input: DepositSettlement,
  today: string,
): Promise<DepositActionResult> {
  const deposit = await lockDeposit(tx, actor, depositId);
  const { currency, contractId, totals } = deposit;
  const amountMinor =
    input.type === "voided"
      ? deposit.amountMinor
      : minorAmount(input.amount, currency);
  const invoiceId = input.type === "applied" ? input.invoiceId : null;
  const retry = await retryOf(
    tx,
    depositId,
    input.requestKey,
    (first) =>
      first.type === input.type &&
      first.amountMinor === amountMinor &&
      first.invoiceId === invoiceId &&
      !first.reversalOfId,
  );
  if (retry) return retry;
  if (
    (input.type === "voided" || input.type === "forfeited") &&
    !input.reason?.trim()
  )
    throw new AppError("INVALID_INPUT");
  const date = input.type === "voided" ? today : input.date;
  if (date > today || date < localDate(deposit.receivedAt))
    throw new AppError("INVALID_INPUT");
  if (amountMinor > totals.remaining) throw new AppError("CONFLICT");

  const paid =
    input.type === "applied"
      ? await payInvoice(tx, actor, contractId, currency, amountMinor, input)
      : null;
  const reason = "reason" in input ? input.reason : undefined;
  const transaction = await tx.depositTransaction.create({
    data: {
      depositId,
      type: input.type,
      amountMinor,
      transactionDate: asDate(date),
      invoiceId,
      paymentId: paid?.paymentId,
      method: input.type === "refunded" ? input.method : null,
      reference: input.type === "refunded" ? input.reference || null : null,
      reason,
      requestKey: input.requestKey,
      createdById: actor.userId,
    },
  });
  if (input.type === "voided") {
    // Nothing was really received, so undo the original postings.
    await reversePostings(
      tx,
      { depositId, sourceLineId: { in: ["required", "received"] } },
      today,
      input.reason,
      actor,
    );
  } else {
    const event = { date, amountMinor, key: transaction.id };
    await postDeposit(
      tx,
      depositId,
      { ...event, kind: "release", invoice: paid?.invoice },
      actor.userId,
    );
    if (input.type !== "applied")
      await postDeposit(
        tx,
        depositId,
        {
          ...event,
          kind: input.type === "refunded" ? "refund" : "forfeit",
          reason,
        },
        actor.userId,
      );
  }
  await audit(tx, actor, "deposit." + input.type, depositId, {
    transactionId: transaction.id,
    contractId,
    currency,
    amountMinor: amountMinor.toString(),
    ...(paid ? { invoiceId: paid.invoice.id, paymentId: paid.paymentId } : {}),
  });
  if (!actor.preview)
    await logActivity(tx, {
      actorId: actor.userId,
      action: `deposit.${input.type}`,
      propertyId: deposit.propertyId,
      recordId: depositId,
      before: { amountMinor: totals.remaining },
      after: { amountMinor: totals.remaining - amountMinor },
      reason,
      messageValues: {
        currency,
        amountMinor,
        ...(paid ? { invoiceNumber: paid.invoice.number } : {}),
      },
    });
  return result(depositId, transaction.id);
}

async function reversePostings(
  tx: Tx,
  where: Prisma.TenantLedgerEntryWhereInput,
  date: string,
  reason: string,
  actor: DepositActor,
) {
  const entries = await tx.tenantLedgerEntry.findMany({
    where: { ...where, reversalOfId: null },
    orderBy: { postingSequence: "asc" },
    select: { id: true },
  });
  for (const { id } of entries)
    await postReversal(tx, id, date, reason, actor.userId);
}

// Undoes one settlement in full with a linked entry. Undoing an applied
// amount also cancels its payment and reopens the invoice.
export function reverseSettlement(
  db: PrismaClient,
  actor: DepositActor,
  depositId: string,
  transactionId: string,
  input: DepositReasonInput,
  today = localDate(),
): Promise<DepositActionResult> {
  return guarded(() =>
    db.$transaction(async (tx) => {
      const deposit = await lockDeposit(tx, actor, depositId);
      const original = deposit.transactions.find(
        (item) => item.id === transactionId,
      );
      if (!original) throw new AppError("NOT_FOUND");
      const retry = await retryOf(
        tx,
        depositId,
        input.requestKey,
        (first) => first.reversalOfId === transactionId,
      );
      if (retry) return retry;
      // A reversal is final, and a voided deposit is recorded again instead.
      if (
        original.reversalOfId ||
        original.type === "voided" ||
        deposit.transactions.some((item) => item.reversalOfId === original.id)
      )
        throw new AppError("CONFLICT");

      if (original.invoiceId && original.paymentId) {
        await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${original.invoiceId} FOR UPDATE`;
        await tx.payment.update({
          where: { id: original.paymentId },
          data: { status: "refunded" },
        });
        await tx.invoice.updateMany({
          where: { id: original.invoiceId, status: "paid" },
          data: { status: "issued" },
        });
      }
      const reversal = await tx.depositTransaction.create({
        data: {
          depositId,
          type: original.type,
          amountMinor: original.amountMinor,
          transactionDate: asDate(today),
          invoiceId: original.invoiceId,
          paymentId: original.paymentId,
          method: original.method,
          reference: original.reference,
          reason: input.reason,
          reversalOfId: original.id,
          requestKey: input.requestKey,
          createdById: actor.userId,
        },
      });
      await reversePostings(
        tx,
        { depositId, sourceLineId: { endsWith: ":" + original.id } },
        today,
        input.reason,
        actor,
      );
      await audit(tx, actor, "deposit.reverse", depositId, {
        transactionId: reversal.id,
        reversalOf: original.id,
        type: original.type,
        currency: deposit.currency,
        amountMinor: original.amountMinor.toString(),
      });
      const { remaining } = deposit.totals;
      await logActivity(tx, {
        actorId: actor.userId,
        action: "deposit.reverse",
        propertyId: deposit.propertyId,
        recordId: depositId,
        before: { amountMinor: remaining },
        after: { amountMinor: remaining + original.amountMinor },
        reason: input.reason,
        messageValues: {
          currency: deposit.currency,
          amountMinor: original.amountMinor,
        },
      });
      return result(depositId, reversal.id);
    }),
  );
}
