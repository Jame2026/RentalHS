import { nextNumber } from "../document-numbers/document-number.repository.ts";
import type { PrismaClient } from "@prisma/client";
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
  propertyId?: string;
  invoice?: { id: string; number: string; totalMinor: bigint };
};

const addDays = (day: string, days: number) =>
  new Date(asDate(day).getTime() + days * 864e5);

export async function allocateAdvance(
  tx: Db,
  invoiceId: string,
  contractId: string,
  currency: Currency,
  totalMinor: bigint,
) {
  const advances = await tx.$queryRaw<
    { id: string; payment_id: string; amount: string; used: string }[]
  >`
 SELECT a.id, a.payment_id, a.amount::text AS amount,
   COALESCE((
     SELECT SUM(c.amount)
     FROM payment_allocations c
     JOIN invoices ci ON ci.id = c.invoice_id
     WHERE c.applied_from_id = a.id AND ci.status <> 'voided'
   ), 0)::text AS used
 FROM payment_allocations a
 JOIN payments p ON p.id = a.payment_id
 WHERE a.use_type = 'advance_payment'
   AND a.applied_from_id IS NULL
   AND p.status = 'paid'
   AND p.currency = ${currency}::"Currency"
   AND p.tenant_id IN (SELECT tenant_id FROM contract_tenants WHERE contract_id = ${contractId})
 ORDER BY p.paid_at NULLS LAST, a.created_at, a.id
 FOR UPDATE OF a, p`;
  let remaining = totalMinor;
  let applied = 0n;
  for (const advance of advances) {
    if (remaining <= 0n) break;
    const free =
      toMinor(advance.amount, currency) - toMinor(advance.used, currency);
    if (free <= 0n) continue;
    const amount = free < remaining ? free : remaining;
    const part = fromMinor(amount, currency);
    await tx.paymentAllocation.create({
      data: {
        paymentId: advance.payment_id,
        useType: "invoice",
        invoiceId,
        appliedFromId: advance.id,
        amount: part,
      },
    });
    remaining -= amount;
    applied += amount;
  }
  return applied;
}

export function dueDate(
  today: string,
  dueDay: number | null | undefined,
  dueDays: number,
) {
  if (!dueDay) return addDays(today, dueDays);
  const [year, month, day] = today.split("-").map(Number);
  const inMonth = (index: number) => {
    const last = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, index, Math.min(dueDay, last)));
  };
  const due = inMonth(month - 1);
  return due.getUTCDate() >= day ? due : inMonth(month);
}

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
  const rate = contract.exchangeRate ?? context.exchangeRate;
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
      exchangeRate: rate?.rate ?? null,
      exchangeRateDate: rate ? asDate(rate.date) : null,
      snapshot: {
        // Penalties can increase the live invoice total after issuance.
        issuedTotalMinor: totalMinor.toString(),
        tenant: contract.tenant,
        ...(contract.tenantKm ? { tenantKm: contract.tenantKm } : {}),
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
  await postInvoice(tx, invoice.id, actorId);
  return invoice;
}

async function generateInTransaction(
  tx: Db,
  { actorId, propertyIds, today, context }: GenerateRequest,
  contractId: string,
  expectedTotalMinor: bigint,
): Promise<GenerateOne> {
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
  if (result.totalMinor !== expectedTotalMinor)
    return { contractId, outcome: "changed" };

  const number = (
    await nextNumber(tx, "invoice", contractId, context.period.replace("-", ""))
  ).number;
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
    propertyId: contract.propertyId,
    invoice: { id: invoice.id, number, totalMinor: result.totalMinor },
  };
}

export const batchOptions = { timeout: 120_000 };

type BatchContract = { id: string; expectedTotalMinor: bigint };

export async function generateInvoiceBatch(
  tx: Db,
  request: GenerateRequest,
  contracts: BatchContract[],
) {
  // Acquire contract locks consistently across overlapping batches, but keep request order.
  const results: GenerateOne[] = [];
  const ordered = contracts
    .map((row, index) => ({ ...row, index }))
    .sort((a, b) => a.id.localeCompare(b.id));
  for (const { id, expectedTotalMinor, index } of ordered) {
    results[index] = await generateInTransaction(
      tx,
      request,
      id,
      expectedTotalMinor,
    );
  }
  return results;
}

export async function generateInvoices(
  db: PrismaClient,
  request: GenerateRequest,
  contracts: BatchContract[],
  onError: (error: unknown) => void = () => {},
): Promise<GenerateOne[]> {
  try {
    return await db.$transaction(
      (tx) => generateInvoiceBatch(tx, request, contracts),
      batchOptions,
    );
  } catch (error) {
    onError(error);
    return contracts.map(({ id }) => ({ contractId: id, outcome: "failed" }));
  }
}

export type PenaltyCandidate = {
  invoiceId: string;
  currency: Currency;
  balanceMinor: bigint;
  daysLate: number;
};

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

export async function applyPenalty(
  db: PrismaClient,
  actorId: string | null,
  invoiceId: string,
  amountMinor: bigint,
  key: string,
  rule: Rule,
  currency: Currency,
) {
  return db.$transaction((tx) =>
    applyPenaltyInTransaction(
      tx,
      actorId,
      invoiceId,
      amountMinor,
      key,
      rule,
      currency,
    ),
  );
}

export async function applyPenaltyInTransaction(
  tx: Db,
  actorId: string | null,
  invoiceId: string,
  amountMinor: bigint,
  key: string,
  rule: Rule,
  currency: Currency,
) {
  const inserted = await tx.invoiceItem.createMany({
    skipDuplicates: true,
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
  if (!inserted.count) return false;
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
}
