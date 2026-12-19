import type { Rental } from "@/shared/schemas/room.schema";
import {
  invoiceSchema,
  demoInvoiceSchema,
} from "@/shared/schemas/invoice.schema";
import { application } from "../../config/application";
import { requireScope } from "../../guards/require-permission";
import { handleRequest } from "../../errors/error-handler";
import { AppError } from "../../errors/app-error";
import { readJson } from "../../lib/response";
import { rentals } from "../rooms/room.repository";
import { renderInvoice } from "../../templates/invoice/render";

// The PDF exports tenant details, so the room must lie in a property where the
// caller may generate invoices. Other rooms are reported as absent.
async function findInvoiceRow(
  body: unknown,
  propertyIds: readonly string[],
): Promise<Rental | undefined> {
  const lookup = invoiceSchema.safeParse(body);
  if (!lookup.success) throw new AppError("INVALID_INPUT");
  const row = await rentals.find(lookup.data.id, propertyIds);
  if (!row) throw new AppError("NOT_FOUND");
  return row;
}

export function generateInvoice(request: Request) {
  return handleRequest(async () => {
    // Check access before reading the body so signed-out callers get 401.
    const propertyIds = application.demo
      ? null
      : await requireScope("invoices:generate");
    const body = await readJson(request);
    const row = propertyIds
      ? await findInvoiceRow(body, propertyIds)
      : demoInvoiceSchema.safeParse(body).data;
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
