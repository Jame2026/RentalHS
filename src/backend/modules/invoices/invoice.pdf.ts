import { getTranslations } from "next-intl/server";
import { formatDayMonthYear } from "@/shared/utils/date";
import { formatMoney } from "@/frontend/utils/format-currency";
import type { Currency } from "@/shared/types/currency.types";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireScope } from "../../guards/require-permission";
import { minorDigits } from "../billing/billing.constants";
import { renderLines } from "../../templates/invoice/render";

const lineKeys: Record<string, string> = {
  rent: "billingLineRent",
  fee: "billingLineFees",
  electricity: "billingLineElectricity",
  water: "billingLineWater",
  charge: "billingLineCharges",
  discount: "billingLineDiscounts",
  penalty: "billingColPenalty",
};

const money = (minor: bigint, currency: Currency) =>
  formatMoney(Number(minor) / 10 ** minorDigits[currency], currency);

// A stored invoice as a PDF, from its issued snapshot lines. Invoices outside
// the caller's properties are reported as absent.
export function getInvoicePdf(id: string) {
  return handleRequest(async () => {
    if (application.demo) throw new AppError("NOT_FOUND");
    const propertyIds = await requireScope("invoices:read");
    const invoice = await prisma.invoice.findFirst({
      where: {
        id,
        contract: { room: { floor: { propertyId: { in: propertyIds } } } },
      },
      include: { items: { orderBy: { createdAt: "asc" } } },
    });
    if (!invoice) throw new AppError("NOT_FOUND");
    const t = await getTranslations();
    const snapshot = (invoice.snapshot ?? {}) as Record<string, unknown>;
    const text = (key: string) => String(snapshot[key] ?? "");
    const lines = [
      `${t("billingColInvoice")} ${invoice.number}`,
      `${t("billingColTenant")} — ${text("tenant")}`,
      `${t("billingColRoom")} — ${text("property")} · ${text("room")}`,
      `${t("billingColDue")} — ${formatDayMonthYear(invoice.dueDate)}`,
      ...invoice.items.map(
        (item) =>
          `${t(lineKeys[item.kind] ?? "billingLineCharges")} — ${money(item.amountMinor, invoice.currency)}`,
      ),
    ];
    if (invoice.exchangeRate)
      lines.push(
        t("billingExchangeRate", { rate: invoice.exchangeRate.toString() }),
      );
    lines.push(
      `${t("billingLineTotal")} — ${money(invoice.totalMinor, invoice.currency)}`,
    );
    const pdf = await renderLines(lines);
    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.number}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
