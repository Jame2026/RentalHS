import { z } from "zod";
import { rentalSchema } from "@/shared/rental";
import { application } from "../../config/application";
import { requirePermission } from "../../guards/require-permission";
import { handleRequest } from "../../errors/error-handler";
import { AppError } from "../../errors/app-error";
import { readJson } from "../../lib/response";
import { prisma } from "../../database/prisma";
import { renderInvoice } from "../../templates/invoice/render";

export function generateInvoice(request: Request) {
  return handleRequest(async () => {
    if (!application.demo) await requirePermission("invoices:generate");
    const body = await readJson(request);
    const lookup = z.object({ id: z.string().min(1) }).safeParse(body);
    const row = application.demo
      ? rentalSchema.safeParse(body).data
      : lookup.success
        ? await prisma.rental.findUnique({ where: { id: lookup.data.id } })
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
