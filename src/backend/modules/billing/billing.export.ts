import { z } from "zod";
import { locales } from "@/shared/constants/locales";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { getTranslations } from "../../lib/translations";
import { logExport } from "../audit-logs/export.activity";
import { csvField, safeCell } from "../tenant-ledger/tenant-ledger.calculator";
import { requireBillingScope } from "./billing.policy";
import { loadGeneratedInvoices, loadGenerationBatch } from "./billing.repository";

const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/);
const batchValues = z.object({
  count: z.number().int(),
  invoiceIds: z.array(id).min(1).max(500),
}).refine(({ count, invoiceIds }) => count === invoiceIds.length && new Set(invoiceIds).size === count);
const snapshot = z.object({
  tenant: z.string(), room: z.string(), issuedTotalMinor: z.string().regex(/^\d+$/).optional(),
});

export async function exportBillingResult(batchId: string, locale: string | null) {
  if (application.demo) throw new AppError("FORBIDDEN");
  const actor = await requireBillingScope("invoices:generate");
  const language = z.enum(locales).nullish().safeParse(locale);
  if (!id.safeParse(batchId).success || !language.success) throw new AppError("INVALID_INPUT");
  const batch = await loadGenerationBatch(prisma, actor.userId, batchId);
  const values = batchValues.safeParse(batch?.messageValues);
  if (!values.success) throw new AppError("NOT_FOUND");
  const { invoiceIds } = values.data;
  const invoices = await loadGeneratedInvoices(prisma, actor.propertyIds, invoiceIds);
  const byId = new Map(invoices.map(invoice => [invoice.id, invoice]));
  const period = invoices[0]?.period?.toISOString().slice(0, 7);
  // Never release a partial batch after a membership change.
  if (!period || byId.size !== invoiceIds.length) throw new AppError("NOT_FOUND");
  const t = await getTranslations({ locale: language.data ?? undefined });
  const header = [t("billingCsvContract"), t("billingColTenant"), t("billingColRoom"), t("billingCsvOutcome"), t("billingColInvoice"), t("billingCsvTotal"), t("billingCsvCurrency")];
  const outcome = t("billingResultGenerated");
  const rows = invoiceIds.map(key => {
    const invoice = byId.get(key);
    const saved = snapshot.safeParse(invoice?.snapshot);
    if (!invoice || invoice.period?.toISOString().slice(0, 7) !== period || !saved.success) throw new AppError("NOT_FOUND");
    return [invoice.contractId, saved.data.tenant, saved.data.room, outcome, invoice.number, saved.data.issuedTotalMinor ?? invoice.totalMinor.toString(), invoice.currency];
  });
  const csv = "\uFEFF" + [header, ...rows].map(row => row.map(value => csvField(safeCell(value))).join(",")).join("\r\n");
  await logExport("billing.export", batchId, invoices.map(i => i.contract.room.floor.propertyId));
  return { csv, period };
}
