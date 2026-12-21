import { getTranslations } from "../../lib/translations";
import { formatDayMonthYear } from "@/shared/utils/date";
import { formatMoney } from "@/frontend/utils/format-currency";
import type { Currency } from "@/shared/types/currency.types";
import type { Property, PropertyFile } from "@prisma/client";
import { readStoredFile } from "../../integrations/storage/private-files";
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

// The property's payment details today, or null when it has none.
async function paymentBlock(
  property: Pick<
    Property,
    "bankName" | "accountName" | "accountNumber" | "paymentNote"
  > & { files: PropertyFile[] },
  t: (key: string) => string,
) {
  const [qr] = property.files;
  const lines = [
    [t("propBankName"), property.bankName],
    [t("propAccountName"), property.accountName],
    [t("propAccountNumber"), property.accountNumber],
  ].flatMap(([label, value]) => (value ? [`${label} — ${value}`] : []));
  if (property.paymentNote) lines.push(property.paymentNote);
  if (!lines.length && !qr) return null;
  // A missing file must not stop the invoice.
  const bytes = qr && (await readStoredFile(qr.storageKey).catch(() => null));
  return {
    title: t("propPayment"),
    lines,
    image: bytes
      ? `data:${qr.mimeType};base64,${bytes.toString("base64")}`
      : null,
  };
}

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
      include: {
        items: { orderBy: { createdAt: "asc" } },
        contract: {
          select: {
            room: {
              select: {
                floor: {
                  select: {
                    property: {
                      select: {
                        bankName: true,
                        accountName: true,
                        accountNumber: true,
                        paymentNote: true,
                        files: { where: { kind: "payment_qr" }, take: 1 },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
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
    const { property } = invoice.contract.room.floor;
    const pdf = await renderLines(lines, await paymentBlock(property, t));
    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.number}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
