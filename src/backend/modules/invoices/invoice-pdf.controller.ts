import { z } from "zod";
import { contractInvoiceSchema } from "@/shared/schemas/contract.schema";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { getDraftInvoicePdf, getInvoicePdf } from "./invoice.pdf";

const paramsSchema = z.object({
  id: z
    .string()
    .max(64)
    .regex(/^[\w-]+$/),
});
const disposition = z.enum(["inline", "attachment"]).default("attachment");
const storedQuery = z.strictObject({ disposition });
const draftQuery = contractInvoiceSchema.extend({ disposition });

export function invoicePdfHandler(kind: "stored" | "draft") {
  return (request: Request, context: { params: Promise<{ id: string }> }) =>
    handleRequest(async () => {
      const params = paramsSchema.safeParse(await context.params);
      const search = new URL(request.url).searchParams;
      if (!params.success || search.size !== new Set(search.keys()).size)
        throw new AppError("INVALID_INPUT");

      const { id } = params.data;
      const query = Object.fromEntries(search);
      let response: Response;
      if (kind === "draft") {
        const input = draftQuery.safeParse(query);
        if (!input.success) throw new AppError("INVALID_INPUT");
        const { period, expectedTotalMinor } = input.data;
        response = await getDraftInvoicePdf(id, period, expectedTotalMinor);
      } else {
        if (!storedQuery.safeParse(query).success)
          throw new AppError("INVALID_INPUT");
        response = await getInvoicePdf(id);
      }
      if (response.ok) {
        const header =
          response.headers.get("Content-Disposition") ?? "attachment";
        response.headers.set(
          "Content-Disposition",
          header.replace(/^[^;]+/, query.disposition ?? "attachment"),
        );
      }
      return response;
    });
}
