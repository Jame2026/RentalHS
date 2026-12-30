import { logExport } from "../audit-logs/export.activity";
import type { Property, PropertyFile } from "@prisma/client";
import { readStoredFile } from "../../integrations/storage/private-files";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { handleRequest } from "../../errors/error-handler";
import { getTranslations } from "../../lib/translations";
import { invoicePdf } from "../../templates/invoice/document";
import { resolveInvoice } from "./invoice.service";

type Translate = (key: string) => string;

// The property's payment details today, or null when it has none.
async function paymentBlock(
  property: Pick<
    Property,
    "bankName" | "accountName" | "accountNumber" | "paymentNote"
  > & { files: PropertyFile[] },
  t: Translate,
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

// A stored invoice as a PDF, from the lines and rate saved when it was issued.
export function getInvoicePdf(id: string) {
  return handleRequest(async () => {
    const invoice = await resolveInvoice(id);
    const [en, km] = await Promise.all([
      getTranslations({ locale: "en" }),
      getTranslations({ locale: "km" }),
    ]);
    const label: Translate = (key) => {
      if (invoice.language === "en") return en(key);
      if (invoice.language === "km") return km(key);
      return `${en(key)} / ${km(key)}`;
    };
    const saved = application.demo
      ? null
      : await prisma.invoice.findUniqueOrThrow({
          where: { id: invoice.id },
          select: {
            contract: {
              select: {
                room: {
                  select: {
                    floor: {
                      select: {
                        property: {
                          select: {
                            id: true,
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
    const property = saved?.contract.room.floor.property;
    const pdf = await invoicePdf(
      invoice,
      property ? await paymentBlock(property, label) : null,
    );
    const response = new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.number}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
    if (property) await logExport("invoice.export", invoice.id, [property.id]);
    return response;
  });
}
