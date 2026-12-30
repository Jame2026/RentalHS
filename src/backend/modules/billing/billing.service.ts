import type {
  AutomationView,
  BillingContractsResponse,
  BillingHistoryEntry,
  BillingPreview,
  BillingResult,
  BillingSummary,
  GenerationOutcome,
  OverduePreview,
  OverdueResult,
  OverdueRow,
} from "@/shared/types/billing.types";
import type {
  AutomationSettings,
  BillingQuery,
} from "@/shared/schemas/billing.schema";
import { billingMonth, localDate, timeZone } from "@/shared/utils/date";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { logActivity } from "../audit-logs/activity.service";
import { startDueRenewals } from "../contracts/contract.rollover";
import { calculateContract, toMinor } from "./billing.calculator";
import { auditActions } from "./billing.constants";
import {
  applyPenaltyInTransaction,
  batchOptions,
  dueDate,
  generateInvoiceBatch,
  oncePenaltyKey,
  penaltyAmount,
  penaltyKey,
} from "./billing.generator";
import { propertyPenalty } from "./billing.fees";
import {
  CurrencyTotals,
  previewTotals,
  toBillableContract,
} from "./billing.mapper";
import { requireBillingScope, type BillingActor } from "./billing.policy";
import {
  loadAutomation,
  loadContracts,
  loadExchangeRate,
  loadHistory,
  loadOverdueInvoices,
  loadPenaltyRule,
  loadPeriodInvoices,
  loadPolicy,
  saveAutomation,
} from "./billing.repository";
import {
  sampleContracts,
  sampleExchangeRate,
  sampleOverdue,
  samplePenaltyRule,
} from "./billing.sample";
import type { CalculationContext, ContractInput } from "./billing.types";

const outcomes: GenerationOutcome[] = [
  "generated",
  "alreadyBilled",
  "missingReadings",
  "incomplete",
  "changed",
  "failed",
];

function countOutcomes(results: { outcome: GenerationOutcome }[]) {
  const counts = Object.fromEntries(
    outcomes.map((o) => [o, 0]),
  ) as BillingResult["counts"];
  for (const row of results) counts[row.outcome] += 1;
  return counts;
}

async function context(period: string): Promise<CalculationContext> {
  if (application.demo)
    return {
      period,
      exchangeRate: sampleExchangeRate,
      policy: { proration: "full", applyAdvance: false, dueDays: 7 },
    };
  const [exchangeRate, policy] = await Promise.all([
    loadExchangeRate(prisma, period),
    loadPolicy(prisma),
  ]);
  return { period, exchangeRate, policy };
}

async function contractsFor(
  actor: BillingActor | null,
  period: string,
  ids?: readonly string[],
): Promise<ContractInput[]> {
  if (!actor) {
    const rows = sampleContracts();
    return ids ? rows.filter((row) => ids.includes(row.id)) : rows;
  }
  await startDueRenewals(prisma);
  return loadContracts(prisma, actor.propertyIds, period, ids);
}

const scopeFor = (
  permission: Parameters<typeof requireBillingScope>[0],
  propertyId?: string,
) =>
  application.demo
    ? Promise.resolve(null)
    : requireBillingScope(permission, propertyId);

// Print only complete, still-unbilled calculations. Unlike the interactive
// list, a document request must not start renewals or apply advances.
export async function monthlyDraft(
  id: string,
  period: string,
  expected: string,
) {
  const actor = await scopeFor("invoices:read");
  const contract = actor
    ? (await loadContracts(prisma, actor.propertyIds, period, [id]))[0]
    : sampleContracts().find((row) => row.id === id);
  if (!contract) throw new AppError("NOT_FOUND");
  const ctx = await context(period);
  const calculation = calculateContract(contract, ctx);
  if (
    calculation.status !== "unbilled" ||
    calculation.totalMinor.toString() !== expected
  )
    throw new AppError("CONFLICT");
  return {
    contract,
    calculation,
    rate: contract.exchangeRate ?? ctx.exchangeRate,
    due: dueDate(localDate(), contract.dueDay, ctx.policy.dueDays),
  };
}

export async function listBillableContracts(
  query: BillingQuery,
): Promise<BillingContractsResponse> {
  const actor = await scopeFor("invoices:read", query.propertyId);
  const ctx = await context(query.period);
  const inputs = await contractsFor(actor, query.period);
  return {
    period: query.period,
    propertyId: query.propertyId ?? null,
    exchangeRate: ctx.exchangeRate,
    contracts: inputs.map((input) =>
      toBillableContract(
        input,
        calculateContract(input, ctx),
        ctx.exchangeRate,
      ),
    ),
    sample: application.demo,
  };
}

export async function getBillingSummary(
  query: BillingQuery,
): Promise<BillingSummary> {
  const actor = await scopeFor("invoices:read", query.propertyId);
  const billed = new CurrencyTotals();
  const collected = new CurrencyTotals();
  const outstanding = new CurrencyTotals();
  const invoices = actor
    ? await loadPeriodInvoices(prisma, actor.propertyIds, query.period)
    : [];
  for (const invoice of invoices) {
    let paid = 0n;
    let cash = 0n;
    for (const { amount, payment } of invoice.allocations) {
      const minor = toMinor(amount.toString(), invoice.currency);
      paid += minor;
      if (payment.method !== "security_deposit") cash += minor;
    }
    billed.add(invoice.currency, invoice.totalMinor);
    collected.add(invoice.currency, cash);
    outstanding.add(invoice.currency, invoice.totalMinor - paid);
  }
  return {
    period: query.period,
    invoicesIssued: invoices.length,
    billed: billed.toJSON(),
    collected: collected.toJSON(),
    outstanding: outstanding.toJSON(),
  };
}

export async function previewBilling(body: {
  period: string;
  propertyId?: string;
  contractIds: string[];
}): Promise<BillingPreview> {
  const actor = await scopeFor("invoices:read", body.propertyId);
  const ctx = await context(body.period);
  const inputs = await contractsFor(actor, body.period, body.contractIds);
  // Unknown or out-of-scope contracts are reported as absent.
  if (inputs.length !== new Set(body.contractIds).size)
    throw new AppError("NOT_FOUND");
  const contracts = inputs.map((input) =>
    toBillableContract(input, calculateContract(input, ctx), ctx.exchangeRate),
  );
  const eligible = contracts.filter((row) => row.status === "unbilled");
  return {
    period: body.period,
    selected: contracts.length,
    eligible: eligible.map((row) => row.id),
    skipped: contracts
      .filter((row) => row.status !== "unbilled")
      .map((row) => ({ id: row.id, reason: row.status })),
    totals: previewTotals(eligible.map((contract) => ({ contract }))),
    contracts,
  };
}

export async function generateBilling(body: {
  period: string;
  propertyId?: string;
  contracts: { id: string; expectedTotalMinor: string }[];
}): Promise<BillingResult> {
  const actor = await scopeFor("invoices:generate", body.propertyId);
  const ids = body.contracts.map((row) => row.id);
  const ctx = await context(body.period);
  const inputs = await contractsFor(actor, body.period, ids);
  if (inputs.length !== ids.length) throw new AppError("NOT_FOUND");
  const byId = new Map(inputs.map((input) => [input.id, input]));
  let batchId: string | undefined;
  let results: BillingResult["results"];
  if (!actor) {
    // Demo: calculate the outcome without writing anything.
    results = body.contracts.map(({ id, expectedTotalMinor }, index) => {
      const input = byId.get(id)!;
      const calc = calculateContract(input, ctx);
      let outcome: GenerationOutcome =
        calc.status === "unbilled"
          ? "generated"
          : calc.status === "billed"
            ? "alreadyBilled"
            : calc.status;
      if (
        outcome === "generated" &&
        calc.totalMinor.toString() !== expectedTotalMinor
      )
        outcome = "changed";
      return {
        contractId: id,
        tenant: input.tenant,
        room: input.room,
        outcome,
        invoice:
          outcome === "generated"
            ? {
                id: "sample-invoice-" + id,
                number: `INV-${body.period.replace("-", "")}-${String(index + 1).padStart(5, "0")}`,
                totalMinor: calc.totalMinor.toString(),
                currency: input.currency,
              }
            : undefined,
      };
    });
  } else {
    const generated = await prisma.$transaction(async (tx) => {
      const rows = await generateInvoiceBatch(
        tx,
        {
          actorId: actor.userId,
          propertyIds: actor.propertyIds,
          today: localDate(),
          context: ctx,
        },
        body.contracts.map((row) => ({
          id: row.id,
          expectedTotalMinor: BigInt(row.expectedTotalMinor),
        })),
      );
      const invoiceIds = rows.flatMap((row) =>
        row.invoice ? [row.invoice.id] : [],
      );
      if (!invoiceIds.length) return { rows, batchId: undefined };
      const properties = new Set(
        rows.filter((row) => row.invoice).map((row) => row.propertyId!),
      );
      const batch = await tx.auditLog.create({
        data: {
          userId: actor.userId,
          action: auditActions.generate,
          entity: "billing",
          metadata: {
            period: body.period,
            propertyIds: actor.propertyIds,
            counts: countOutcomes(rows),
          },
        },
      });
      await logActivity(tx, {
        actorId: actor.userId,
        action: auditActions.generate,
        propertyId: properties.size === 1 ? [...properties][0] : null,
        recordId: batch.id,
        messageValues: { count: invoiceIds.length, invoiceIds },
      });
      return { rows, batchId: batch.id };
    }, batchOptions);
    batchId = generated.batchId;
    results = generated.rows.map((row) => ({
      contractId: row.contractId,
      tenant: byId.get(row.contractId)?.tenant ?? "",
      room: byId.get(row.contractId)?.room ?? "",
      outcome: row.outcome,
      invoice: row.invoice && {
        ...row.invoice,
        totalMinor: row.invoice.totalMinor.toString(),
        currency: byId.get(row.contractId)?.currency ?? "USD",
      },
    }));
  }
  return {
    period: body.period,
    batchId,
    total: results.length,
    counts: countOutcomes(results),
    results,
    sample: !actor,
  };
}

export async function billingHistory(
  propertyId?: string,
): Promise<BillingHistoryEntry[]> {
  const actor = await scopeFor("invoices:read", propertyId);
  if (!actor) return [];
  const rows = await loadHistory(prisma, auditActions.generate, 50);
  return rows.flatMap((row) => {
    const meta = row.metadata as {
      period?: string;
      propertyIds?: string[];
      counts?: Record<GenerationOutcome, number>;
    } | null;
    if (
      !meta?.period ||
      !meta.propertyIds?.every((id) => actor.propertyIds.includes(id))
    )
      return [];
    const counts = meta.counts;
    return [
      {
        id: row.id,
        at: row.createdAt.toISOString(),
        period: meta.period,
        generated: counts?.generated ?? 0,
        skipped:
          (counts?.alreadyBilled ?? 0) +
          (counts?.missingReadings ?? 0) +
          (counts?.incomplete ?? 0) +
          (counts?.changed ?? 0),
        failed: counts?.failed ?? 0,
      },
    ];
  });
}

const daysBetween = (from: Date, today: string) =>
  Math.round((Date.parse(today + "T00:00:00Z") - from.getTime()) / 864e5);

async function overdueRows(actor: BillingActor) {
  const today = localDate();
  const [general, invoices, rate] = await Promise.all([
    loadPenaltyRule(prisma),
    loadOverdueInvoices(prisma, actor.propertyIds, today),
    loadExchangeRate(prisma, billingMonth(new Date())),
  ]);
  const rows = invoices.flatMap((invoice) => {
    const paid = invoice.allocations.reduce(
      (sum, a) => sum + toMinor(a.amount.toString(), invoice.currency),
      0n,
    );
    const balanceMinor = invoice.totalMinor - paid;
    if (balanceMinor <= 0n) return [];
    const { property } = invoice.contract.room.floor;
    const own = propertyPenalty(property);
    const rule = own === undefined ? general : own;
    const key = own ? oncePenaltyKey : penaltyKey(today);
    const daysLate = daysBetween(invoice.dueDate, today);
    const penalty = rule
      ? penaltyAmount(
          rule,
          {
            invoiceId: invoice.id,
            currency: invoice.currency,
            balanceMinor,
            daysLate,
          },
          // The rate saved on the invoice comes first.
          invoice.exchangeRate?.toString() ?? rate?.rate ?? null,
        )
      : null;
    const view: OverdueRow = {
      invoiceId: invoice.id,
      number: invoice.number,
      tenant: invoice.contract.tenants[0]?.tenant.name ?? "",
      room: invoice.contract.room.unit,
      currency: invoice.currency,
      dueDate: invoice.dueDate.toISOString().slice(0, 10),
      daysLate,
      balanceMinor: balanceMinor.toString(),
      penaltyMinor: rule ? (penalty ?? 0n).toString() : null,
      alreadyApplied: own
        ? invoice.items.length > 0
        : invoice.items.some((item) => item.sourceKey === key),
    };
    return [
      {
        view,
        rule,
        key,
        propertyId: property.id,
        property: own ? property : null,
      },
    ];
  });
  return rows;
}

export async function previewOverdue(body: {
  propertyId?: string;
}): Promise<OverduePreview> {
  const actor = await scopeFor("penalties:apply", body.propertyId);
  if (!actor)
    return {
      rules: [{ property: null, rule: samplePenaltyRule }],
      rows: sampleOverdue(),
      sample: true,
    };
  const rows = await overdueRows(actor);
  const rules = new Map<string, OverduePreview["rules"][number]>();
  for (const { rule, property } of rows)
    if (rule)
      rules.set(property?.id ?? "", {
        property: property?.name ?? null,
        rule: {
          method: rule.method,
          amount: rule.amount,
          currency: rule.currency,
          graceDays: rule.graceDays,
          maxMinor: rule.maxMinor,
        },
      });
  return {
    rules: [...rules.values()],
    rows: rows.map(({ view }) => view),
    sample: false,
  };
}

export async function applyOverdue(body: {
  propertyId?: string;
  invoiceIds: string[];
}): Promise<OverdueResult> {
  const actor = await scopeFor("penalties:apply", body.propertyId);
  if (!actor) {
    const known = sampleOverdue().filter((row) =>
      body.invoiceIds.includes(row.invoiceId),
    );
    return {
      applied: known.length,
      skipped: body.invoiceIds.length - known.length,
      sample: true,
    };
  }
  const rows = await overdueRows(actor);
  // Never charge without a rule.
  if (!rows.some(({ rule }) => rule)) throw new AppError("CONFLICT");
  return prisma.$transaction(async (tx) => {
    let applied = 0;
    for (const id of [...new Set(body.invoiceIds)].sort()) {
      const row = rows.find(({ view }) => view.invoiceId === id);
      const amount = BigInt(row?.view.penaltyMinor ?? "0");
      if (!row?.rule || row.view.alreadyApplied || amount <= 0n) continue;
      if (
        await applyPenaltyInTransaction(
          tx,
          actor.userId,
          id,
          amount,
          row.key,
          row.rule,
          row.view.currency,
        )
      ) {
        await logActivity(tx, {
          actorId: actor.userId,
          action: "billing.overdue.apply",
          propertyId: row.propertyId,
          recordId: id,
          messageValues: {
            amountMinor: amount,
            currency: row.view.currency,
            invoiceNumber: row.view.number,
          },
        });
        applied += 1;
      }
    }
    return {
      applied,
      skipped: body.invoiceIds.length - applied,
      sample: false,
    };
  }, batchOptions);
}

export function nextRun(
  settings: AutomationSettings,
  now = new Date(),
): string | null {
  if (!settings.enabled) return null;
  const [hour, minute] = settings.time.split(":").map(Number);
  const [year, month] = billingMonth(now).split("-").map(Number);
  for (let offset = 0; offset < 2; offset++) {
    const at = new Date(
      Date.UTC(year, month - 1 + offset, settings.day, hour - 7, minute),
    );
    if (at > now) return at.toISOString();
  }
  return null;
}

export async function getAutomation(): Promise<AutomationView> {
  if (!application.demo) await requireBillingScope("invoices:read");
  const { settings, configured } = application.demo
    ? { settings: { enabled: false, day: 1, time: "08:00" }, configured: false }
    : await loadAutomation(prisma);
  const last = application.demo
    ? []
    : await loadHistory(prisma, auditActions.automationRun, 1);
  return {
    ...settings,
    timeZone,
    configured,
    lastRun: last[0]
      ? {
          at: last[0].createdAt.toISOString(),
          result: JSON.stringify(last[0].metadata ?? {}),
        }
      : null,
    nextRun: nextRun(settings),
  };
}

export async function updateAutomation(
  settings: AutomationSettings,
): Promise<AutomationView> {
  if (application.demo) throw new AppError("FORBIDDEN");
  const actor = await requireBillingScope("billing:configure");
  await prisma.$transaction(
    async (tx) => {
      const before = await loadAutomation(tx);
      const saved = await saveAutomation(tx, settings);
      await logActivity(tx, {
        actorId: actor.userId,
        action: auditActions.automation,
        recordId: saved.id,
        before: before.settings,
        after: settings,
      });
      await tx.auditLog.create({
        data: {
          userId: actor.userId,
          action: auditActions.automation,
          entity: "billing",
          metadata: settings,
        },
      });
    },
    { isolationLevel: "Serializable" },
  );
  return getAutomation();
}
