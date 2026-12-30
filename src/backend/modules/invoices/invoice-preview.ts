import type { InvoiceTemplate } from "@/shared/schemas/invoice-settings";
import { invoiceHtml, invoicePdf } from "../../templates/invoice/document";
import { prepareInvoice } from "./invoice.pdf";

// A settings preview has a layout and branding, but no billing record.
export async function previewInvoice(
  propertyId: string,
  template: InvoiceTemplate,
  format: "html" | "pdf",
): Promise<Response> {
  const { invoice, payment } = await prepareInvoice(
    {
      state: "template",
      id: "",
      number: "",
      period: null,
      issueDate: "",
      dueDate: "",
      tenant: "",
      tenantKm: "",
      language: "both",
      property: "",
      propertyKm: "",
      address: "",
      room: "",
      currency: "USD",
      exchangeRate: null,
      lines: [],
      totalMinor: "0",
      paidMinor: "0",
      dueMinor: "0",
      payments: [],
      canPay: false,
    },
    propertyId,
    template,
  );
  const headers = { "Cache-Control": "private, no-store" };
  if (format === "html")
    return Response.json(
      { html: await invoiceHtml(invoice, payment) },
      { headers },
    );
  return new Response(await invoicePdf(invoice, payment), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="invoice-template.pdf"',
    },
  });
}
