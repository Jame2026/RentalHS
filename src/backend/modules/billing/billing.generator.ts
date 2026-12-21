import { Prisma, type PrismaClient } from "@prisma/client";
import type { Currency } from "../../../shared/types/currency.types.ts";
import type { GenerationOutcome } from "../../../shared/types/billing.types.ts";
import type { PenaltyRule } from "../../../shared/schemas/billing.schema.ts";
import {
  calculateContract,
  convert,
  fromMinor,
  penaltyFor,
  toMinor,
} from "./billing.calculator.ts";
import { auditActions } from "./billing.constants.ts";
import {
  asDate,
  loadContracts,
  periodDates,
  type Db,
} from "./billing.repository.ts";
import type {
  CalculationContext,
  ContractInput,
  Line,
} from "./billing.types.ts";
import { postInvoice } from "../tenant-ledger/tenant-ledger.posting.ts";

export type GenerateRequest = {
  actorId: string | null;
  propertyIds: readonly string[];
  today: string;
  context: CalculationContext;
};

export type GenerateOne = {
  contractId: string;
  outcome: GenerationOutcome;
  invoice?: { id: string; number: string; totalMinor: bigint };
};

const addDays = (day: string, days: number) =>
  new Date(asDate(day).getTime() + days * 864e5);

function isUniqueViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

// Applies unallocated confirmed payments from the contract's tenants, oldest
// first, in the invoice currency. Payment rows are locked to avoid double use.
export async function allocateAdvance(
  tx: Db,
  invoiceId: string,
  contractId: string,
  currency: Currency,
  totalMinor: bigint,
) {
  const payments = await tx.$queryRaw<
    { id: string; amount: string; used: string }[]
  >`
 SELECT p.id, p.amount::text AS amount,
   COALESCE((SELECT SUM(a.amount) FROM payment_allocations a WHERE a.payment_id=p.id),0)::text AS used
 FROM payments p
 WHERE p.status='paid' AND p.currency=${currency}::"Currency"
   AND p.tenant_id IN (SELECT tenant_id FROM contract_tenants WHERE contract_id=${contractId})
 ORDER BY p.paid_at NULLS LAST, p.id
 FOR UPDATE OF p`;
  let remaining = totalMinor;
  let applied = 0n;
  for (const payment of payments) {
    if (remaining <= 0n) break;
    const free =
      toMinor(payment.amount, currency) - toMinor(payment.used, currency);
    if (free <= 0n) continue;
    const amount = free < remaining ? free : remaining;
    const part = fromMinor(amount, currency);
    await tx.paymentAllocation.upsert({
      where: { paymentId_invoiceId: { paymentId: payment.id, invoiceId } },
      update: { amount: { increment: part } },
      create: { paymentId: payment.id, invoiceId, amount: part },
    });
    remaining -= amount;
    applied += amount;
  }
  return applied;
}

// The contract's or property's due day on or after the issue date, or the policy's days.
export function dueDate(
  today: string,
  dueDay: number | null | undefined,
  dueDays: number,
) {
  if (!dueDay) return addDays(today, dueDays);
  const [year, month, day] = today.split("-").map(Number);
  // A shorter month uses its last day, so day 31 never spills into the next.
  const inMonth = (index: number) => {
    const last = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, index, Math.min(dueDay, last)));
  };
  const due = inMonth(month - 1);
  return due.getUTCDate() >= day ? due : inMonth(month);
}

// Stores one issued invoice with its lines, links the charges it bills and
// posts the ledger debits in the caller's transaction.
export async function createInvoice(
  tx: Db,
  { actorId, today, context }: Omit<GenerateRequest, "propertyIds">,
  contract: ContractInput,
  {
    lines,
    totalMinor,
    kind,
    number,
  }: {
    lines: Line[];
    totalMinor: bigint;
    kind: "monthly" | "final";
    number: string;
  },
) {
  const converted = lines.some(
    (line) => line.sourceCurrency !== contract.currency,
  );
  const invoice = await tx.invoice.create({
    data: {
      contractId: contract.id,
      number,
      kind,
      period: periodDates(context.period).start,
      issueDate: asDate(today),
      dueDate: dueDate(today, contract.dueDay, context.policy.dueDays),
      currency: contract.currency,
      totalMinor,
      status: "issued",
      exchangeRate: converted ? context.exchangeRate?.rate : null,
      exchangeRateDate:
        converted && context.exchangeRate
          ? asDate(context.exchangeRate.date)
          : null,
      snapshot: {
        tenant: contract.tenant,
        room: contract.room,
        property: contract.property,
        reference: contract.reference,
        policy: context.policy,
      },
      items: {
        create: lines.map((line) => ({
          kind: line.kind,
          description: line.description,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          amountMinor: line.amountMinor,
          snapshot: {
            ...line.snapshot,
            sourceCurrency: line.sourceCurrency,
            sourceMinor: line.sourceMinor.toString(),
          },
        })),
      },
    },
    select: { id: true },
  });
  const chargeIds = contract.charges.map((charge) => charge.id);
  if (chargeIds.length)
    await tx.tenantCharge.updateMany({
      where: { id: { in: chargeIds }, invoiceId: null },
      data: { invoiceId: invoice.id },
    });
  // Ledger debits commit with the invoice, one entry per item.
  await postInvoice(tx, invoice.id, actorId);
  return invoice;
}

export async function nextInvoiceNumber(tx: Db, period: string) {
  const [{ value }] = await tx.$queryRaw<{ value: bigint }[]>`
 SELECT nextval('invoice_number_seq') AS value`;
  return `INV-${period.replace("-", "")}-${String(value).padStart(5, "0")}`;
}

async function generateInTransaction(
  tx: Db,
  { actorId, propertyIds, today, context }: GenerateRequest,
  contractId: string,
  expectedTotalMinor: bigint,
): Promise<GenerateOne> {
  // Serialize runs on the same contract; the unique index is the final guard.
  const locked = await tx.$queryRaw<{ id: string }[]>`
 SELECT c.id FROM contracts c JOIN rooms r ON r.id=c.room_id JOIN floors f ON f.id=r.floor_id
 WHERE c.id=${contractId} AND f.property_id = ANY(${[...propertyIds]}::text[])
 FOR UPDATE OF c`;
  if (!locked.length) return { contractId, outcome: "failed" };
  const [contract] = await loadContracts(tx, propertyIds, context.period, [
    contractId,
  ]);
  if (!contract) return { contractId, outcome: "failed" };
  const result = calculateContract(contract, context);
  if (result.status === "billed")
    return { contractId, outcome: "alreadyBilled" };
  if (result.status !== "unbilled")
    return { contractId, outcome: result.status };
  // Revalidate: never issue an amount the user did not review.
  if (result.totalMinor !== expectedTotalMinor)
    return { contractId, outcome: "changed" };

  const number = await nextInvoiceNumber(tx, context.period);
  const invoice = await createInvoice(
    tx,
    { actorId, today, context },
    contract,
    {
      lines: result.lines,
      totalMinor: result.totalMinor,
      kind: "monthly",
      number,
    },
  );
  const advance = context.policy.applyAdvance
    ? await allocateAdvance(
        tx,
        invoice.id,
        contractId,
        contract.currency,
        result.totalMinor,
      )
    : 0n;
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action: auditActions.invoice,
      entity: "invoice",
      entityId: invoice.id,
      metadata: {
        number,
        contractId,
        period: context.period,
        totalMinor: result.totalMinor.toString(),
        advanceMinor: advance.toString(),
      },
    },
  });
  return {
    contractId,
    outcome: "generated",
    invoice: { id: invoice.id, number, totalMinor: result.totalMinor },
  };
}

// One transaction per contract: a failure rolls back that invoice only and is
// reported, so the rest of the run still completes.
export async function generateInvoices(
  db: PrismaClient,
  request: GenerateRequest,
  contracts: { id: string; expectedTotalMinor: bigint }[],
  onError: (error: unknown) => void = () => {},
): Promise<GenerateOne[]> {
  const results: GenerateOne[] = [];
  for (const { id, expectedTotalMinor } of contracts) {
    try {
      results.push(
        await db.$transaction((tx) =>
          generateInTransaction(tx, request, id, expectedTotalMinor),
        ),
      );
    } catch (error) {
      if (isUniqueViolation(error))
        results.push({ contractId: id, outcome: "alreadyBilled" });
      else {
        onError(error);
        results.push({ contractId: id, outcome: "failed" });
      }
    }
  }
  return results;
}

export type PenaltyCandidate = {
  invoiceId: string;
  currency: Currency;
  balanceMinor: bigint;
  daysLate: number;
};

// The rule in settings charges at most once a month, a property's own late fee
// once for each invoice.
export const penaltyKey = (today: string) => "penalty:" + today.slice(0, 7);
export const oncePenaltyKey = "penalty:once";

type Rule = Omit<PenaltyRule, "approvedAt">;

export function penaltyAmount(
  rule: Rule,
  candidate: PenaltyCandidate,
  exchangeRate: string | null,
) {
  const amount = penaltyFor(
    {
      ...rule,
      amount:
        rule.method === "percent"
          ? rule.amount
          : Number(
              convert(
                BigInt(rule.amount),
                rule.currency,
                candidate.currency,
                exchangeRate,
              ) ?? -1n,
            ),
      maxMinor:
        rule.maxMinor === undefined
          ? undefined
          : Number(
              convert(
                BigInt(rule.maxMinor),
                rule.currency,
                candidate.currency,
                exchangeRate,
              ) ?? -1n,
            ),
    },
    candidate.balanceMinor,
    candidate.daysLate,
  );
  return amount < 0n ? null : amount;
}

// Adds at most one penalty line per invoice and month; the unique source key
// rejects a second run. Total and audit history change in the same transaction.
export async function applyPenalty(
  db: PrismaClient,
  actorId: string | null,
  invoiceId: string,
  amountMinor: bigint,
  key: string,
  rule: Rule,
  currency: Currency,
) {
  try {
    return await db.$transaction(async (tx) => {
      await tx.invoiceItem.create({
        data: {
          invoiceId,
          kind: "penalty",
          description: "penalty",
          unitPrice: fromMinor(amountMinor, currency),
          amountMinor,
          sourceKey: key,
          snapshot: {
            method: rule.method,
            amount: rule.amount,
            graceDays: rule.graceDays,
          },
        },
      });
      await tx.invoice.update({
        where: { id: invoiceId },
        data: { totalMinor: { increment: amountMinor } },
      });
      await postInvoice(tx, invoiceId, actorId);
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: auditActions.penalty,
          entity: "invoice",
          entityId: invoiceId,
          metadata: { key, amountMinor: amountMinor.toString() },
        },
      });
      return true;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}
