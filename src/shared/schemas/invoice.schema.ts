import { z } from "zod";
import { idSchema } from "../utils/validation.ts";
import { currencies } from "../constants/currencies.ts";
import { tenantName } from "./tenant.schema.ts";

// Persistent invoices resolve the unit server-side. Demo PDFs accept sample data.
export const invoiceSchema = z.object({ id: idSchema });
export const demoInvoiceSchema = z.object({
  unit: z.string().trim().min(1).max(32),
  tenant: tenantName,
  rentMinor: z.string().regex(/^\d{1,12}$/),
  currency: z.enum(currencies),
});
export type InvoiceRequest = z.infer<typeof invoiceSchema>;
