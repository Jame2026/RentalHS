import { fullAddress } from "@/shared/utils/address";
import { logExport } from "../audit-logs/export.activity";
import { monthlyDraft } from "../billing/billing.service";
import { readStoredFile } from "../../integrations/storage/private-files";
import { handleRequest } from "../../errors/error-handler";
import { getTranslations } from "../../lib/translations";
import { invoicePdf } from "../../templates/invoice/document";
import { resolveInvoice } from "./invoice.service";
import { readingPairs } from "./invoice.repository";
import { previewProperty, printDetails } from "./invoice-print.repository";
import { loadInvoiceSettings } from "../invoice-settings/repository";
import {
  initialInvoiceSettings,
  newInvoiceTemplate,
  type InvoiceTemplate,
} from "@/shared/schemas/invoice-settings";

type Document = Parameters<typeof invoicePdf>[0];
type Details = Awaited<ReturnType<typeof printDetails>>;

type Property = NonNullable<Details>["property"];

async function picture(
  property: Property | null,
  kind: "gallery" | "payment_qr",
) {
  const file = property?.files.find((item) => item.kind === kind);
  if (!file) return null;
  const bytes = await readStoredFile(file.storageKey).catch(() => null);
  return bytes
    ? `data:${file.mimeType};base64,${bytes.toString("base64")}`
    : null;
}

async function paymentBlock(
  property: Pick<
    Property,
    "bankName" | "accountName" | "accountNumber" | "paymentNote"
  >,
  language: Document["language"],
  image: string | null,
) {
  const [en, km] = await Promise.all([
    getTranslations({ locale: "en" }),
    getTranslations({ locale: "km" }),
  ]);
  const t = (key: string) => {
    if (language === "en") return en(key);
    if (language === "km") return km(key);
    return `${en(key)} / ${km(key)}`;
  };
  const lines = [
    [t("propBankName"), property.bankName],
    [t("propAccountName"), property.accountName],
    [t("propAccountNumber"), property.accountNumber],
  ].flatMap(([label, value]) => (value ? [`${label} — ${value}`] : []));
  if (property.paymentNote) lines.push(property.paymentNote);
  if (!lines.length && !image) return null;
  return {
    title: t("propPayment"),
    lines,
    image,
  };
}

// Share branding and payment settings across templates, drafts and issued copies.
export async function prepareInvoice(
  source: Document,
  propertyOrId: Property | string | null,
  template: InvoiceTemplate,
) {
  const property =
    typeof propertyOrId === "string"
      ? await previewProperty(propertyOrId)
      : propertyOrId;
  const language =
    template.language === "tenant" ? source.language : template.language;
  const logo = template.logo || (await picture(property, "gallery"));
  const invoice: Document = {
    ...source,
    template,
    language,
    property: source.property || property?.name || "",
    propertyKm: source.propertyKm || property?.nameKm || "",
    address:
      template.address ||
      source.address ||
      (property ? fullAddress(property) : ""),
    contact:
      template.contact ||
      [property?.managerPhone, property?.managerEmail]
        .filter(Boolean)
        .join(" · "),
    logo: logo || undefined,
    notes: template.notes || undefined,
  };
  // Switch the entire payment block together: never pair a custom account with the property QR.
  if (template.payment === "custom") {
    return {
      invoice,
      payment: await paymentBlock(template, language, template.qr || null),
    };
  }
  const payment =
    template.payment === "property" && property
      ? await paymentBlock(
          property,
          language,
          await picture(property, "payment_qr"),
        )
      : null;
  return { invoice, payment };
}

async function render(invoice: Document, info: Details) {
  const property = info?.property;
  const purpose = info?.kind ?? "monthly";
  const settings = property
    ? await loadInvoiceSettings(property.id)
    : initialInvoiceSettings;
  const template =
    settings.templates.find(
      (item) => item.isDefault && item.purpose === purpose,
    ) ?? newInvoiceTemplate(purpose, purpose, purpose);
  const ready = await prepareInvoice(
    {
      ...invoice,
      contractNumber: invoice.contractNumber ?? info?.number,
      floor: invoice.floor ?? info?.floor,
      tenantPhone: info?.tenant?.phone ?? undefined,
    },
    property ?? null,
    template,
  );
  const pdf = await invoicePdf(ready.invoice, ready.payment);
  const draft = invoice.state === "draft";
  const name = draft ? `draft-${invoice.period}` : invoice.number;
  if (property)
    await logExport(draft ? "billing.export" : "invoice.export", invoice.id, [
      property.id,
    ]);
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name.replace(/[^a-zA-Z0-9_.-]/g, "_")}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export function getInvoicePdf(id: string) {
  return handleRequest(async () => {
    const invoice = await resolveInvoice(id);
    return render(invoice, await printDetails({ invoiceId: invoice.id }));
  });
}

export function getDraftInvoicePdf(
  id: string,
  period: string,
  expected: string,
) {
  return handleRequest(async () => {
    const { contract, calculation, rate, due } = await monthlyDraft(
      id,
      period,
      expected,
    );
    const info = await printDetails({
      contractId: id,
      propertyId: contract.propertyId,
    });
    const total = calculation.totalMinor.toString();
    return render(
      {
        id,
        period,
        state: "draft",
        number: "",
        issueDate: "",
        dueDate: due.toISOString().slice(0, 10),
        tenant: contract.tenant,
        tenantKm: contract.tenantKm ?? "",
        language: info?.tenant?.language ?? "both",
        property: contract.property,
        propertyKm: info?.property.nameKm ?? "",
        address: info ? fullAddress(info.property) : "",
        room: contract.room,
        floor: contract.floor,
        contractNumber: contract.reference,
        currency: contract.currency,
        exchangeRate: rate?.rate ?? null,
        totalMinor: total,
        paidMinor: "0",
        dueMinor: total,
        payments: [],
        canPay: false,
        lines: calculation.lines.map((line, index) => ({
          id: String(index),
          kind: line.kind,
          description: line.description,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          unit: String(line.snapshot.unit ?? ""),
          readings: readingPairs(line.snapshot.meters),
          sourceCurrency: line.sourceCurrency,
          sourceMinor: line.sourceMinor.toString(),
          amountMinor: line.amountMinor.toString(),
        })),
      },
      info,
    );
  });
}
