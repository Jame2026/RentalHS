import {
  invoiceSchema,
  demoInvoiceSchema,
} from "@/shared/schemas/invoice.schema";
import { application } from "../../config/application";
import { requirePermission } from "../../guards/require-permission";
import { handleRequest } from "../../errors/error-handler";
import { AppError } from "../../errors/app-error";
import { readJson } from "../../lib/response";
import { rentals } from "../rooms/room.repository";
import { renderInvoice } from "../../templates/invoice/render";

export function generateInvoice(request: Request) {
  return handleRequest(async () => {
    if (!application.demo) await requirePermission("invoices:generate");
    const body = await readJson(request);
    const lookup = invoiceSchema.safeParse(body);
    const row = application.demo
      ? demoInvoiceSchema.safeParse(body).data
      : lookup.success
        ? await rentals.find(lookup.data.id)
        : null;
    if (!row?.tenant) throw new AppError("INVALID_INPUT");
    const pdf = await renderInvoice(row);
    return new Response(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "no-store",
      },
    });
  });
}
