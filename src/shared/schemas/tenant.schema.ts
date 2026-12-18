import { idSchema } from "../utils/validation.ts";
import { z } from "zod";
export const tenantLabel = z.string().trim().max(80);
export const tenantName = tenantLabel.min(1);
export const tenantSchema = z.strictObject({ tenant: tenantName });
export const tenantAssignmentSchema = tenantSchema.extend({ id: idSchema });
export const tenantRemovalSchema = z.strictObject({ previous: tenantName });
export const tenantChange = z
  .object({
    previous: z.string().max(80),
    tenant: z.union([tenantName, z.literal("")]),
  })
  .strict();

export type TenantInput = z.infer<typeof tenantSchema>;
export type TenantChange = z.infer<typeof tenantChange>;
