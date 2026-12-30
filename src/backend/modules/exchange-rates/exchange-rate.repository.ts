import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  ExchangeRateChange,
  ExchangeRateView,
} from "../../../shared/schemas/exchange-rate.schema.ts";
import {
  asDate,
  dayOf,
  loadExchangeRate,
  loadOwnRates,
} from "../billing/billing.repository.ts";

export async function loadRateView(
  db: Prisma.TransactionClient | PrismaClient,
  organizationId: string,
  today: string,
): Promise<Omit<ExchangeRateView, "sample">> {
  const [own, general, rows] = await Promise.all([
    loadOwnRates(db, [organizationId], asDate(today)),
    loadExchangeRate(db, today.slice(0, 7)),
    db.exchangeRate.findMany({
      where: { organizationId, base: "USD", quote: "KHR" },
      orderBy: { effectiveDate: "desc" },
      take: 24,
    }),
  ]);
  return {
    current: own.get(organizationId) ?? general,
    history: rows.map((row) => ({
      rate: row.rate.toString(),
      date: dayOf(row.effectiveDate),
    })),
  };
}

// Issued invoices keep the rate saved on them. Only later invoices use this.
export async function saveRate(
  db: PrismaClient,
  { userId, organizationId }: { userId: string; organizationId: string },
  { rate, effectiveDate }: ExchangeRateChange,
) {
  // Keep read and counter helpers independent of the server request context.
  const { logActivity } = await import("../audit-logs/activity.service.ts");
  await db.$transaction(async (tx) => {
    const key = {
      organizationId,
      base: "USD",
      quote: "KHR",
      effectiveDate: asDate(effectiveDate),
    } as const;
    // Serialize the first write too, when there is no rate row to lock.
    await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId} FOR UPDATE`;
    const where = { organizationId_base_quote_effectiveDate: key };
    const select = { rate: true, base: true, quote: true, effectiveDate: true };
    const before = await tx.exchangeRate.findUnique({ where, select });
    const { id, ...after } = await tx.exchangeRate.upsert({
      where,
      select: { id: true, ...select },
      update: { rate },
      create: { ...key, rate },
    });
    await logActivity(tx, {
      actorId: userId,
      action: "exchange_rate.update",
      organizationId,
      propertyId: null,
      recordId: id,
      before: before ?? {},
      after,
    });
  });
}
