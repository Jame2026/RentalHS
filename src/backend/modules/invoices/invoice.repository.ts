import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  InvoicePaymentInput,
  InvoiceQuery,
  InvoiceState,
} from "../../../shared/schemas/invoice-payment.schema.ts";
import type {
  InvoiceDetail,
  InvoiceRow,
} from "../../../shared/types/invoice.types.ts";
import type { RecordPaymentResult } from "../../../shared/types/tenant-ledger.types.ts";
import { fullAddress } from "../../../shared/utils/address.ts";
import { localDate } from "../../../shared/utils/date.ts";
import { AppError } from "../../errors/app-error.ts";
import { convert, fromMinor } from "../billing/billing.calculator.ts";
import { asDate, dayOf, type Db } from "../billing/billing.repository.ts";
import { isUniqueViolation } from "../contracts/contract.common.ts";
import { parseAmount } from "../tenant-ledger/tenant-ledger.calculator.ts";
import {
  minorOf,
  recordPaymentIn,
} from "../tenant-ledger/tenant-ledger.repository.ts";

const paid = { where: { payment: { status: "paid" } } } as const;
const rowSelect = {
  id: true,
  number: true,
  period: true,
  issueDate: true,
  dueDate: true,
  currency: true,
  totalMinor: true,
  exchangeRate: true,
  status: true,
  snapshot: true,
  allocations: { ...paid, select: { amount: true } },
  contract: {
    select: {
      tenants: {
        orderBy: [{ isPrimary: "desc" }, { tenantId: "asc" }],
        take: 1,
        select: {
          tenant: { select: { name: true, nameKm: true, language: true } },
        },
      },
      room: {
        select: {
          unit: true,
          floor: { select: { propertyId: true, property: true } },
        },
      },
    },
  },
} satisfies Prisma.InvoiceSelect;
type Row = Prisma.InvoiceGetPayload<{ select: typeof rowSelect }>;

const inProperties = (propertyIds: readonly string[]) => ({
  contract: { room: { floor: { propertyId: { in: [...propertyIds] } } } },
});

function toRow(row: Row, today: string): InvoiceRow {
  const total = row.totalMinor;
  const paidMinor = row.allocations.reduce(
    (sum, a) => sum + minorOf(a.amount, row.currency),
    0n,
  );
  const due = total - paidMinor;
  let state: InvoiceState = "unpaid";
  if (row.status === "voided") state = "voided";
  else if (due <= 0n) state = "paid";
  else if (dayOf(row.dueDate) < today) state = "overdue";
  else if (paidMinor > 0n) state = "partial";
  // The names printed on the invoice when it was issued.
  const saved = (row.snapshot ?? {}) as Record<string, unknown>;
  const { room, tenants } = row.contract;
  const tenant = tenants[0]?.tenant;
  return {
    id: row.id,
    number: row.number,
    tenant: String(saved.tenant ?? tenant?.name ?? ""),
    tenantKm: String(saved.tenantKm ?? tenant?.nameKm ?? ""),
    property: String(saved.property ?? room.floor.property.name),
    room: String(saved.room ?? room.unit),
    period: row.period ? dayOf(row.period).slice(0, 7) : null,
    issueDate: dayOf(row.issueDate),
    dueDate: dayOf(row.dueDate),
    currency: row.currency,
    totalMinor: total.toString(),
    paidMinor: paidMinor.toString(),
    dueMinor: (due > 0n ? due : 0n).toString(),
    exchangeRate: row.exchangeRate?.toString() ?? null,
    state,
  };
}

export async function listInvoices(
  db: Db | PrismaClient,
  propertyIds: readonly string[],
  query: InvoiceQuery,
  today = localDate(),
): Promise<InvoiceRow[]> {
  const like = (contains: string) => ({
    contains,
    mode: "insensitive" as const,
  });
  const text = query.q || query.number;
  const rows = await db.invoice.findMany({
    where: {
      ...inProperties(query.propertyId ? [query.propertyId] : propertyIds),
      status: { not: "draft" },
      ...(query.period ? { period: asDate(query.period + "-01") } : {}),
      ...(text
        ? {
            OR: [
              { number: like(text) },
              { contract: { room: { unit: like(text) } } },
              {
                contract: {
                  tenants: {
                    some: {
                      tenant: {
                        OR: [{ name: like(text) }, { nameKm: like(text) }],
                      },
                    },
                  },
                },
              },
            ],
          }
        : {}),
    },
    orderBy: [{ issueDate: "desc" }, { number: "desc" }],
    take: 500,
    select: rowSelect,
  });
  return rows
    .map((row) => toRow(row, today))
    .filter((row) => !query.status || row.state === query.status);
}

// "E-103:130-150, E-103-2:0-35" -> both pairs.
export function readingPairs(meters: unknown) {
  return String(meters ?? "")
    .split(", ")
    .flatMap((part) => {
      const match = /:([\d.]+)-([\d.]+)$/.exec(part);
      return match ? [{ previous: match[1], current: match[2] }] : [];
    });
}

export async function findInvoice(
  db: Db | PrismaClient,
  propertyIds: readonly string[],
  payIn: readonly string[],
  id: string,
  today = localDate(),
): Promise<InvoiceDetail> {
  const row = await db.invoice.findFirst({
    where: { id, status: { not: "draft" }, ...inProperties(propertyIds) },
    select: {
      ...rowSelect,
      items: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      allocations: {
        ...paid,
        orderBy: { createdAt: "asc" },
        select: {
          amount: true,
          appliedFromId: true,
          payment: { include: { receipt: true } },
        },
      },
    },
  });
  if (!row) throw new AppError("NOT_FOUND");
  const { property, propertyId } = row.contract.room.floor;
  const base = toRow(row, today);
  return {
    ...base,
    advanceMinor: row.allocations
      .reduce(
        (sum, part) =>
          part.appliedFromId ? sum + minorOf(part.amount, row.currency) : sum,
        0n,
      )
      .toString(),
    propertyKm: property.nameKm ?? "",
    address: fullAddress(property),
    language: row.contract.tenants[0]?.tenant.language ?? "both",
    lines: row.items.map((item) => {
      const saved = (item.snapshot ?? {}) as Record<string, unknown>;
      return {
        id: item.id,
        kind: item.kind,
        description: item.description,
        quantity: item.quantity.toString(),
        unit: String(saved.unit ?? ""),
        readings: readingPairs(saved.meters),
        unitPrice: item.unitPrice.toString(),
        sourceMinor: String(saved.sourceMinor ?? item.amountMinor),
        sourceCurrency:
          saved.sourceCurrency === "KHR"
            ? "KHR"
            : saved.sourceCurrency === "USD"
              ? "USD"
              : row.currency,
        amountMinor: item.amountMinor.toString(),
      };
    }),
    payments: row.allocations.map(({ amount, payment }) => ({
      id: payment.id,
      number: payment.number ?? "",
      receipt: payment.receipt?.number ?? "",
      date: localDate(payment.paidAt ?? payment.createdAt),
      method: payment.method,
      reference: payment.reference ?? "",
      amountMinor: minorOf(amount, row.currency).toString(),
      received:
        payment.receivedMinor !== null && payment.receivedCurrency
          ? {
              minor: payment.receivedMinor.toString(),
              currency: payment.receivedCurrency,
            }
          : null,
    })),
    canPay:
      base.state !== "paid" &&
      base.state !== "voided" &&
      payIn.includes(propertyId),
  };
}

// Records one payment for each currency handed over, together or not at all.
// Riel for a dollar invoice is counted at the rate saved on that invoice, so
// the invoice keeps one currency and later rates never change it.
export async function payInvoice(
  db: PrismaClient,
  actorId: string,
  propertyIds: readonly string[],
  invoiceId: string,
  input: InvoicePaymentInput,
): Promise<{ payments: RecordPaymentResult[]; duplicate: boolean }> {
  const keyOf = (currency: string) => `${input.requestKey}:${currency}`;
  // A resubmitted form finds what the first one saved.
  const sent = async () =>
    db.payment.findMany({
      where: {
        requestKey: { in: input.parts.map((part) => keyOf(part.currency)) },
        allocations: {
          some: { invoiceId, invoice: inProperties(propertyIds) },
        },
      },
      include: { receipt: true },
    });
  const again = async () => {
    const rows = await sent();
    if (rows.length !== input.parts.length) return null;
    return {
      duplicate: true,
      payments: rows.map((row) => ({
        paymentId: row.id,
        number: row.number ?? "",
        receipt: row.receipt?.number ?? "",
        appliedMinor: minorOf(row.amount, row.currency).toString(),
        advanceMinor: "0",
        currency: row.currency,
        duplicate: true,
      })),
    };
  };
  const first = await again();
  if (first) return first;
  try {
    return await db.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
 SELECT i.id FROM invoices i
 JOIN contracts c ON c.id=i.contract_id JOIN rooms r ON r.id=c.room_id JOIN floors f ON f.id=r.floor_id
 WHERE i.id=${invoiceId} AND f.property_id = ANY(${[...propertyIds]}::text[])
 FOR UPDATE OF i`;
      if (!locked) throw new AppError("NOT_FOUND");
      const invoice = await tx.invoice.findUniqueOrThrow({
        where: { id: invoiceId },
        include: {
          allocations: { ...paid, select: { amount: true } },
          contract: {
            select: {
              tenants: {
                orderBy: [
                  { isPrimary: "desc" },
                  { createdAt: "asc" },
                  { tenantId: "asc" },
                ],
                take: 1,
                select: { tenantId: true },
              },
            },
          },
        },
      });
      const tenantId = invoice.contract.tenants[0]?.tenantId;
      if (invoice.status !== "issued" || !tenantId)
        throw new AppError("CONFLICT");
      const { currency } = invoice;
      const rate = invoice.exchangeRate?.toString() ?? null;
      const due =
        invoice.totalMinor -
        invoice.allocations.reduce(
          (sum, a) => sum + minorOf(a.amount, currency),
          0n,
        );
      const parts = input.parts.map((part) => {
        const receivedMinor = parseAmount(part.amount, part.currency);
        const minor = convert(receivedMinor, part.currency, currency, rate);
        if (minor === null || minor <= 0n) throw new AppError("INVALID_INPUT");
        return { ...part, receivedMinor, minor };
      });
      // Change is given back by hand, so more than is owed is a typing error.
      if (parts.reduce((sum, part) => sum + part.minor, 0n) > due)
        throw new AppError("INVALID_INPUT");
      const payments: RecordPaymentResult[] = [];
      for (const part of parts) {
        const result = await recordPaymentIn(
          tx,
          actorId,
          propertyIds,
          {
            tenantId,
            amount: fromMinor(part.minor, currency),
            currency,
            method: part.method,
            date: input.date,
            reference: part.reference || undefined,
            notes: input.notes || undefined,
            invoiceIds: [invoiceId],
            requestKey: keyOf(part.currency),
          },
          part.currency === currency
            ? undefined
            : {
                minor: part.receivedMinor,
                currency: part.currency,
                rate: rate!,
              },
        );
        if (!result) throw new AppError("CONFLICT");
        payments.push(result);
      }
      return { payments, duplicate: false };
    });
  } catch (error) {
    const settled = error instanceof AppError && error.code === "CONFLICT";
    if (!settled && !isUniqueViolation(error)) throw error;
    // The same form sent twice at once finds what the first one saved.
    // Otherwise the invoice is settled or the reference number already used.
    const saved = await again();
    if (saved) return saved;
    throw new AppError("CONFLICT");
  }
}
