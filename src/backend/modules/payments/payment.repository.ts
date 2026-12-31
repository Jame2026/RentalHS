import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  PaymentListQuery,
  PaymentUseType,
} from "../../../shared/schemas/payment.schema.ts";
import type {
  OpenPaymentItem,
  PaymentDetail,
  PaymentListRow,
  PaymentPageData,
  PaymentStats,
  PaymentTenantOption,
  ReferenceDuplicateWarning,
} from "../../../shared/types/payment.types.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { asDate, dayOf, loadExchangeRate, loadOwnRates } from "../billing/billing.repository.ts";
import {
  computeDisplayMethod,
  convertKhrToUsdCents,
  convertUsdCentsToKhr,
  decimalToUsdCents,
  formatKhr,
  formatUsd,
} from "./payment.calculator.ts";

export type Db = Prisma.TransactionClient | PrismaClient;

export const PAYMENTS_PAGE_SIZE = 25;

// Phnom Penh is UTC+07 year-round.
const dayMs = 86_400_000;
function phnomPenhMidnight(day: string, offsetDays = 0): Date {
  return new Date(Date.parse(`${day}T00:00:00+07:00`) + offsetDays * dayMs);
}

function monthStartDay(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

function nextMonthStartDay(day: string): string {
  const [y, m] = day.slice(0, 7).split("-").map(Number);
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  return `${nextY}-${String(nextM).padStart(2, "0")}-01`;
}

export function scopedPaymentWhere(propertyIds: readonly string[]): Prisma.PaymentWhereInput {
  const ids = [...propertyIds];
  return {
    OR: [
      { contract: { room: { floor: { propertyId: { in: ids } } } } },
      {
        allocations: {
          some: {
            OR: [
              { invoice: { contract: { room: { floor: { propertyId: { in: ids } } } } } },
              { deposit: { contract: { room: { floor: { propertyId: { in: ids } } } } } },
            ],
          },
        },
      },
      {
        tenant: {
          OR: [
            { propertyId: { in: ids } },
            {
              contracts: {
                some: { contract: { room: { floor: { propertyId: { in: ids } } } } },
              },
            },
          ],
        },
      },
    ],
  };
}

export async function getCurrentExchangeRate(
  db: Db,
  organizationIds: readonly string[],
  today = localDate(),
): Promise<{ rate: string | null; date: string | null }> {
  const orgIds = [...new Set(organizationIds.filter(Boolean))];
  if (orgIds.length) {
    const own = await loadOwnRates(db as Prisma.TransactionClient, orgIds, asDate(today));
    for (const id of orgIds) {
      const hit = own.get(id);
      if (hit) return { rate: hit.rate, date: hit.date };
    }
  }
  const general = await loadExchangeRate(db as Prisma.TransactionClient, today.slice(0, 7));
  return general ? { rate: general.rate, date: general.date } : { rate: null, date: null };
}

export async function findDuplicateReferences(
  db: Db,
  propertyIds: readonly string[],
  lines: readonly { method: string; referenceNo?: string }[],
  excludePaymentId?: string,
): Promise<ReferenceDuplicateWarning[]> {
  const checks = lines
    .map((line) => ({
      method: line.method,
      referenceNo: line.referenceNo?.trim() ?? "",
    }))
    .filter((line) => line.referenceNo.length > 0);
  if (!checks.length) return [];

  const rows = await db.paymentMethodLine.findMany({
    where: {
      OR: checks.map((c) => ({
        method: c.method as never,
        referenceNo: { equals: c.referenceNo, mode: "insensitive" },
      })),
      payment: {
        status: "paid",
        ...(excludePaymentId ? { id: { not: excludePaymentId } } : {}),
        ...scopedPaymentWhere(propertyIds),
      },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      method: true,
      referenceNo: true,
      payment: {
        select: {
          paidAt: true,
          createdAt: true,
          receipt: { select: { number: true } },
          number: true,
          tenant: { select: { name: true } },
        },
      },
    },
  });

  return rows.map((row) => ({
    method: row.method,
    referenceNo: row.referenceNo ?? "",
    receiptNo: row.payment.receipt?.number ?? row.payment.number ?? "",
    paidDate: localDate(row.payment.paidAt ?? row.payment.createdAt),
    tenantName: row.payment.tenant.name,
  }));
}

const detailInclude = {
  receipt: { select: { number: true, issuedAt: true } },
  tenant: {
    select: {
      id: true,
      name: true,
      nameKm: true,
      propertyId: true,
      contracts: {
        orderBy: { contract: { startDate: "desc" as const } },
        take: 1,
        select: {
          contract: {
            select: {
              id: true,
              number: true,
              room: {
                select: {
                  unit: true,
                  floor: {
                    select: {
                      propertyId: true,
                      property: { select: { id: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  contract: {
    select: {
      id: true,
      number: true,
      room: {
        select: {
          unit: true,
          floor: {
            select: {
              propertyId: true,
              property: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  },
  recordedBy: { select: { name: true, email: true } },
  voidedBy: { select: { name: true, email: true } },
  methods: { orderBy: { createdAt: "asc" as const } },
  allocations: {
    where: { appliedFromId: null },
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      useType: true,
      invoiceId: true,
      depositId: true,
      appliedFromId: true,
      amount: true,
      invoice: {
        select: {
          id: true,
          number: true,
          period: true,
        },
      },
      applications: {
        where: { invoice: { status: { not: "voided" as const } } },
        select: {
          amount: true,
          invoice: { select: { id: true, number: true } },
        },
      },
    },
  },
} satisfies Prisma.PaymentInclude;

type PaymentWithDetails = Prisma.PaymentGetPayload<{ include: typeof detailInclude }>;

function paymentToUsdCents(payment: {
  amount: Prisma.Decimal;
  currency: "USD" | "KHR";
  exchangeRate: Prisma.Decimal | null;
}): bigint {
  if (payment.currency === "USD") {
    return decimalToUsdCents(payment.amount);
  }
  const rate = payment.exchangeRate?.toString();
  if (!rate) return 0n;
  const riels = BigInt(payment.amount.toFixed(0));
  return convertKhrToUsdCents(riels, rate);
}

function summarizeUseLabels(allocations: PaymentWithDetails["allocations"]): {
  uses: PaymentUseType[];
  useSummary: string[];
} {
  const uses: PaymentUseType[] = [];
  const summary: string[] = [];
  for (const alloc of allocations) {
    if (!uses.includes(alloc.useType)) uses.push(alloc.useType);
    if (alloc.useType === "invoice") {
      summary.push(
        alloc.invoice?.number ??
          (alloc.invoice?.period
            ? `${dayOf(alloc.invoice.period).slice(0, 7)} invoice`
            : "Invoice"),
      );
    } else if (alloc.useType === "security_deposit") {
      summary.push("Security deposit");
    } else {
      summary.push("Advance payment");
    }
  }
  if (!uses.length) {
    uses.push("advance_payment");
    summary.push("Advance payment");
  }
  return { uses, useSummary: [...new Set(summary)] };
}

function savedPaymentRate(payment: PaymentWithDetails): string | null {
  if (payment.exchangeRate) return payment.exchangeRate.toString();
  const khrLine = payment.methods.find((m) => m.currency === "KHR");
  if (!khrLine) return null;
  const riels = BigInt(khrLine.amount.toFixed(0));
  const usdCents = decimalToUsdCents(khrLine.amountUsd);
  if (riels <= 0n || usdCents <= 0n) return null;
  return ((riels * 100n + usdCents / 2n) / usdCents).toString();
}

function mapPaymentRow(payment: PaymentWithDetails, fallbackRate: string | null): PaymentListRow {
  const roomObj = payment.contract?.room ?? payment.tenant.contracts[0]?.contract.room;
  const totalCents = paymentToUsdCents(payment);
  const rate = savedPaymentRate(payment) ?? fallbackRate;
  const totalKhr = rate ? formatKhr(convertUsdCentsToKhr(totalCents, rate)) : "0";
  const methodCodes = payment.methods.length
    ? payment.methods.map((m) => m.method)
    : [payment.method];
  const { displayMethod, label } = computeDisplayMethod(methodCodes);
  const refs = payment.methods.length
    ? payment.methods.map((m) => m.referenceNo?.trim()).filter(Boolean)
    : payment.reference?.trim()
      ? [payment.reference.trim()]
      : [];
  const referenceSummary =
    refs.length > 0 ? refs.join(", ") : displayMethod === "mixed" ? label : null;
  const { uses, useSummary } = summarizeUseLabels(payment.allocations);
  const when = payment.paidAt ?? payment.createdAt;
  return {
    id: payment.id,
    number: payment.number,
    receiptNo: payment.receipt?.number ?? payment.number ?? payment.id.slice(0, 8),
    paidAt: when.toISOString(),
    paidDate: localDate(when),
    status: payment.status,
    tenantId: payment.tenantId,
    tenantName: payment.tenant.name,
    tenantNameKm: payment.tenant.nameKm,
    roomUnit: roomObj?.unit ?? null,
    propertyId: roomObj?.floor.propertyId ?? payment.tenant.propertyId,
    propertyName: roomObj?.floor.property.name ?? null,
    totalUsd: formatUsd(totalCents),
    totalKhr,
    exchangeRate: rate,
    displayMethod,
    methodLabel: label,
    referenceSummary,
    uses,
    useSummary,
  };
}

export function mapPaymentDetail(
  payment: PaymentWithDetails,
  fallbackRate: string | null,
  canVoidRole: boolean,
): PaymentDetail {
  const base = mapPaymentRow(payment, fallbackRate);
  const contractObj = payment.contract ?? payment.tenant.contracts[0]?.contract;
  const blockingMap = new Map<string, string>();
  const allocations = payment.allocations.map((alloc) => {
    const consumedBy = alloc.applications
      .filter((app) => app.invoice !== null)
      .map((app) => {
        const inv = app.invoice!;
        blockingMap.set(inv.id, inv.number);
        return {
          invoiceId: inv.id,
          invoiceNumber: inv.number,
          amountUsd: formatUsd(decimalToUsdCents(app.amount)),
        };
      });
    return {
      id: alloc.id,
      useType: alloc.useType,
      invoiceId: alloc.invoiceId,
      invoiceNumber: alloc.invoice?.number ?? null,
      invoicePeriod: alloc.invoice?.period ? dayOf(alloc.invoice.period).slice(0, 7) : null,
      depositId: alloc.depositId,
      amountUsd: formatUsd(decimalToUsdCents(alloc.amount)),
      appliedFromId: alloc.appliedFromId,
      consumedBy,
    };
  });
  const methods = payment.methods.length
    ? payment.methods.map((m) => ({
        id: m.id,
        method: m.method,
        currency: m.currency,
        amount:
          m.currency === "KHR"
            ? m.amount.toFixed(0)
            : m.amount.toFixed(2),
        amountUsd: m.amountUsd.toFixed(2),
        referenceNo: m.referenceNo,
      }))
    : [
        {
          id: `${payment.id}-legacy`,
          method: payment.method,
          currency: payment.currency,
          amount:
            payment.currency === "KHR"
              ? payment.amount.toFixed(0)
              : payment.amount.toFixed(2),
          amountUsd: base.totalUsd,
          referenceNo: payment.reference,
        },
      ];
  const blockingInvoices = [...blockingMap.entries()].map(
    ([invoiceId, invoiceNumber]) => ({ invoiceId, invoiceNumber }),
  );
  return {
    ...base,
    contractId: contractObj?.id ?? null,
    contractNumber: contractObj?.number ?? null,
    note: payment.notes,
    recordedByName:
      payment.recordedBy?.name ?? payment.recordedBy?.email ?? null,
    voidReason: payment.voidReason,
    voidedByName: payment.voidedBy?.name ?? payment.voidedBy?.email ?? null,
    voidedAt: payment.voidedAt ? payment.voidedAt.toISOString() : null,
    methods,
    allocations,
    blockingInvoices,
    canVoid: canVoidRole && payment.status === "paid",
  };
}

export async function getPaymentStats(
  db: Db,
  propertyIds: readonly string[],
  today: string,
  fallbackRate: string | null,
): Promise<PaymentStats> {
  const scope = scopedPaymentWhere(propertyIds);
  const monthStart = phnomPenhMidnight(monthStartDay(today));
  const nextMonthStart = phnomPenhMidnight(nextMonthStartDay(today));
  const todayStart = phnomPenhMidnight(today);
  const tomorrowStart = phnomPenhMidnight(today, 1);

  const [monthPayments, todayPayments, openInvoices, advances] = await Promise.all([
    db.payment.findMany({
      where: {
        ...scope,
        status: "paid",
        paidAt: { gte: monthStart, lt: nextMonthStart },
      },
      select: { amount: true, currency: true, exchangeRate: true },
    }),
    db.payment.findMany({
      where: {
        ...scope,
        status: "paid",
        paidAt: { gte: todayStart, lt: tomorrowStart },
      },
      select: { amount: true, currency: true, exchangeRate: true },
    }),
    db.invoice.findMany({
      where: {
        status: "issued",
        contract: { room: { floor: { propertyId: { in: [...propertyIds] } } } },
      },
      select: {
        currency: true,
        totalMinor: true,
        exchangeRate: true,
        allocations: {
          where: { payment: { status: "paid" } },
          select: { amount: true },
        },
      },
    }),
    db.paymentAllocation.findMany({
      where: {
        useType: "advance_payment",
        appliedFromId: null,
        payment: { ...scope, status: "paid" },
      },
      select: {
        amount: true,
        applications: {
          where: { invoice: { status: { not: "voided" } } },
          select: { amount: true },
        },
      },
    }),
  ]);

  const receivedThisMonthCents = monthPayments.reduce(
    (sum, p) => sum + paymentToUsdCents(p),
    0n,
  );
  const receivedTodayCents = todayPayments.reduce(
    (sum, p) => sum + paymentToUsdCents(p),
    0n,
  );
  const stillToCollectCents = openInvoices.reduce((sum, inv) => {
    const paid = inv.allocations.reduce(
      (acc, a) => acc + decimalToUsdCents(a.amount),
      0n,
    );
    if (inv.currency === "USD") {
      const due = inv.totalMinor - paid;
      return due > 0n ? sum + due : sum;
    }
    const rate = inv.exchangeRate?.toString() ?? fallbackRate;
    if (!rate) return sum;
    const totalUsd = convertKhrToUsdCents(inv.totalMinor, rate);
    const due = totalUsd - paid;
    return due > 0n ? sum + due : sum;
  }, 0n);

  const advanceHeldCents = advances.reduce((sum, adv) => {
    const total = decimalToUsdCents(adv.amount);
    const used = adv.applications.reduce(
      (acc, c) => acc + decimalToUsdCents(c.amount),
      0n,
    );
    const left = total - used;
    return left > 0n ? sum + left : sum;
  }, 0n);

  return {
    receivedThisMonthUsd: formatUsd(receivedThisMonthCents),
    receivedTodayUsd: formatUsd(receivedTodayCents),
    stillToCollectUsd: formatUsd(stillToCollectCents),
    advancePaymentsHeldUsd: formatUsd(advanceHeldCents),
  };
}

export async function listPayments(
  db: Db,
  propertyIds: readonly string[],
  organizationIds: readonly string[],
  query: PaymentListQuery,
  canRecord: boolean,
  canVoid: boolean,
  today = localDate(),
): Promise<PaymentPageData> {
  const activeProps =
    query.propertyId && propertyIds.includes(query.propertyId)
      ? [query.propertyId]
      : propertyIds;
  const { rate, date: rateDate } = await getCurrentExchangeRate(
    db,
    organizationIds,
    today,
  );
  const scope = scopedPaymentWhere(activeProps);
  const filters: Prisma.PaymentWhereInput[] = [scope];

  if (query.status) filters.push({ status: query.status });
  else filters.push({ status: { in: ["paid", "voided"] } });

  if (query.from) filters.push({ paidAt: { gte: phnomPenhMidnight(query.from) } });
  if (query.to) filters.push({ paidAt: { lt: phnomPenhMidnight(query.to, 1) } });

  if (query.use) {
    filters.push({
      allocations: { some: { useType: query.use, appliedFromId: null } },
    });
  }

  if (query.q) {
    const text = { contains: query.q, mode: "insensitive" as const };
    filters.push({
      OR: [
        { number: text },
        { reference: text },
        { receipt: { number: text } },
        { methods: { some: { referenceNo: text } } },
        { tenant: { name: text } },
        { tenant: { nameKm: text } },
        { contract: { room: { unit: text } } },
        {
          tenant: {
            contracts: { some: { contract: { room: { unit: text } } } },
          },
        },
      ],
    });
  }

  const [allMatched, stats] = await Promise.all([
    db.payment.findMany({
      where: { AND: filters },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      include: detailInclude,
    }),
    getPaymentStats(db, activeProps, today, rate),
  ]);

  let rows = allMatched.map((p) => mapPaymentRow(p, rate));
  if (query.method) {
    rows = rows.filter((row) => row.displayMethod === query.method);
  }
  const total = rows.length;
  const start = (query.page - 1) * PAYMENTS_PAGE_SIZE;
  const paged = rows.slice(start, start + PAYMENTS_PAGE_SIZE);

  return {
    rows: paged,
    total,
    page: query.page,
    pageSize: PAYMENTS_PAGE_SIZE,
    today,
    exchangeRate: rate,
    exchangeRateDate: rateDate,
    stats,
    canRecord,
    canVoid,
  };
}

export async function getPaymentDetail(
  db: Db,
  propertyIds: readonly string[],
  organizationIds: readonly string[],
  id: string,
  canVoidRole: boolean,
  today = localDate(),
): Promise<PaymentDetail | null> {
  const payment = await db.payment.findFirst({
    where: { id, ...scopedPaymentWhere(propertyIds) },
    include: detailInclude,
  });
  if (!payment) return null;
  const { rate } = await getCurrentExchangeRate(db, organizationIds, today);
  return mapPaymentDetail(payment, rate, canVoidRole);
}

/**
 * Searchable tenants in caller's properties with their active/latest contract,
 * room, open invoices, open security deposits, and total amount owed in USD.
 */
export async function listPaymentTenants(
  db: Db,
  propertyIds: readonly string[],
  search?: string,
  today = localDate(),
  options?: {
    offset?: number;
    limit?: number;
    // Deposits are offered only in these properties.
    depositPropertyIds?: readonly string[];
  },
): Promise<PaymentTenantOption[]> {
  const text = search?.trim();
  const contracts = await db.contract.findMany({
    where: {
      status: { in: ["active", "scheduled", "expired", "terminated"] },
      room: { floor: { propertyId: { in: [...propertyIds] } } },
      ...(text
        ? {
            OR: [
              { room: { unit: { contains: text, mode: "insensitive" } } },
              {
                tenants: {
                  some: {
                    tenant: {
                      OR: [
                        { name: { contains: text, mode: "insensitive" } },
                        { nameKm: { contains: text, mode: "insensitive" } },
                        { phone: { contains: text, mode: "insensitive" } },
                      ],
                    },
                  },
                },
              },
            ],
          }
        : {}),
    },
    orderBy: [{ status: "asc" }, { room: { unit: "asc" } }, { startDate: "desc" }],
    include: {
      tenants: {
        orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
        take: 1,
        include: { tenant: true },
      },
      room: {
        select: {
          unit: true,
          floor: {
            select: {
              propertyId: true,
              property: { select: { id: true, name: true, organizationId: true } },
            },
          },
        },
      },
      invoices: {
        where: { status: "issued" },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        include: {
          allocations: {
            where: { payment: { status: "paid" } },
            select: { amount: true },
          },
        },
      },
      deposits: {
        orderBy: { createdAt: "asc" },
        include: {
          allocations: {
            where: {
              useType: "security_deposit",
              payment: { status: "paid" },
            },
            select: { amount: true },
          },
          transactions: {
            select: {
              type: true,
              amountMinor: true,
              reversalOfId: true,
            },
          },
        },
      },
    },
  });

  const orgIds = contracts
    .map((c) => c.room.floor.property.organizationId)
    .filter((id): id is string => Boolean(id));
  const { rate: fallbackRate } = await getCurrentExchangeRate(db, orgIds, today);

  const tenantIds = contracts
    .map((c) => c.tenants[0]?.tenant.id)
    .filter((id): id is string => Boolean(id));
  const advanceRows = tenantIds.length
    ? await db.paymentAllocation.findMany({
        where: {
          useType: "advance_payment",
          appliedFromId: null,
          payment: {
            status: "paid",
            tenantId: { in: tenantIds },
            ...scopedPaymentWhere(propertyIds),
          },
        },
        select: {
          amount: true,
          payment: { select: { tenantId: true } },
          applications: {
            where: { invoice: { status: { not: "voided" } } },
            select: { amount: true },
          },
        },
      })
    : [];
  const advanceByTenant = new Map<string, bigint>();
  for (const adv of advanceRows) {
    const tid = adv.payment.tenantId;
    const total = decimalToUsdCents(adv.amount);
    const used = adv.applications.reduce(
      (sum, c) => sum + decimalToUsdCents(c.amount),
      0n,
    );
    const left = total - used;
    if (left > 0n) {
      advanceByTenant.set(tid, (advanceByTenant.get(tid) ?? 0n) + left);
    }
  }

  const seenTenant = new Set<string>();
  const results: PaymentTenantOption[] = [];

  for (const contract of contracts) {
    const primary = contract.tenants[0]?.tenant;
    if (!primary || seenTenant.has(primary.id)) continue;
    seenTenant.add(primary.id);

    const openItems: OpenPaymentItem[] = [];
    let totalOwedCents = 0n;
    let hasDepositOwed = false;
    let hasOverdue = false;

    // Default order: unpaid security deposits first
    const takesDeposits =
      options?.depositPropertyIds?.includes(contract.room.floor.propertyId) ??
      true;
    for (const deposit of takesDeposits ? contract.deposits : []) {
      const targetCents =
        deposit.currency === "USD"
          ? decimalToUsdCents(deposit.amount)
          : fallbackRate
            ? convertKhrToUsdCents(BigInt(deposit.amount.toFixed(0)), fallbackRate)
            : 0n;
      const paidViaPayments = deposit.allocations.reduce(
        (sum, a) => sum + decimalToUsdCents(a.amount),
        0n,
      );
      const voidedTx = deposit.transactions.reduce((sum, tx) => {
        if (tx.type !== "voided") return sum;
        const amt =
          deposit.currency === "USD"
            ? tx.amountMinor
            : fallbackRate
              ? convertKhrToUsdCents(tx.amountMinor, fallbackRate)
              : 0n;
        return sum + (tx.reversalOfId ? -amt : amt);
      }, 0n);
      const owed = targetCents - paidViaPayments - voidedTx;
      if (owed > 0n) {
        hasDepositOwed = true;
        openItems.push({
          useType: "security_deposit",
          targetId: deposit.id,
          label: "Security deposit",
          labelKm: "ប្រាក់កក់",
          reference: deposit.reference ?? contract.number,
          dueDate: null,
          period: null,
          amountOwedUsd: formatUsd(owed),
          currency: deposit.currency,
        });
        totalOwedCents += owed;
      }
    }

    // Then open invoices by oldest due date
    for (const invoice of contract.invoices) {
      const paid = invoice.allocations.reduce(
        (sum, a) => sum + decimalToUsdCents(a.amount),
        0n,
      );
      const totalCents =
        invoice.currency === "USD"
          ? invoice.totalMinor
          : invoice.exchangeRate
            ? convertKhrToUsdCents(invoice.totalMinor, invoice.exchangeRate.toString())
            : fallbackRate
              ? convertKhrToUsdCents(invoice.totalMinor, fallbackRate)
              : 0n;
      const owed = totalCents - paid;
      if (owed > 0n) {
        const due = dayOf(invoice.dueDate);
        if (due < today) hasOverdue = true;
        const period = invoice.period ? dayOf(invoice.period).slice(0, 7) : null;
        openItems.push({
          useType: "invoice",
          targetId: invoice.id,
          label: period ? `${period} invoice` : invoice.number,
          labelKm: period ? `វិក្កយបត្រ ${period}` : invoice.number,
          reference: invoice.number,
          dueDate: due,
          period,
          amountOwedUsd: formatUsd(owed),
          currency: invoice.currency,
        });
        totalOwedCents += owed;
      }
    }

    const advanceHeldCents = advanceByTenant.get(primary.id) ?? 0n;
    const statusLabel: PaymentTenantOption["statusLabel"] = hasOverdue
      ? "overdue"
      : totalOwedCents > 0n && (hasDepositOwed || contract.status === "scheduled")
        ? "moving_in"
        : totalOwedCents > 0n
          ? "to_pay"
          : advanceHeldCents > 0n
            ? "advance"
            : "paid";

    results.push({
      tenantId: primary.id,
      tenantName: primary.name,
      tenantNameKm: primary.nameKm,
      phone: primary.phone,
      contractId: contract.id,
      contractNumber: contract.number,
      roomUnit: contract.room.unit,
      propertyId: contract.room.floor.propertyId,
      propertyName: contract.room.floor.property.name,
      totalOwedUsd: formatUsd(totalOwedCents),
      advanceHeldUsd: formatUsd(advanceHeldCents),
      isOverdue: hasOverdue,
      statusLabel,
      openItems,
    });
  }

  // Order: overdue first, then most owed descending, then room unit
  results.sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    const owedDiff =
      decimalToUsdCents(b.totalOwedUsd) - decimalToUsdCents(a.totalOwedUsd);
    if (owedDiff !== 0n) return owedDiff > 0n ? 1 : -1;
    return a.roomUnit.localeCompare(b.roomUnit);
  });

  if (options?.offset !== undefined || options?.limit !== undefined) {
    const start = Math.max(0, options.offset ?? 0);
    const take = Math.max(1, Math.min(options.limit ?? 30, 100));
    return results.slice(start, start + take);
  }
  return results;
}
