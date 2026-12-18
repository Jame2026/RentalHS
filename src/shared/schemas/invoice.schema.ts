import { z } from "zod";
import { idSchema } from "../utils/validation.ts";
import { roomSchema } from "./room.schema.ts";
import { tenantName } from "./tenant.schema.ts";

// Persistent invoices resolve the unit server-side. Demo PDFs accept sample data.
export const invoiceSchema = z.object({ id: idSchema });
export const demoInvoiceSchema = roomSchema.extend({ tenant: tenantName });
export type InvoiceRequest = z.infer<typeof invoiceSchema>;
