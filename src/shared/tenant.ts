import { z } from "zod";
export const tenantName = z.string().trim().min(1).max(80);
export const tenantChange = z
  .object({
    previous: z.string().max(80),
    tenant: z.union([tenantName, z.literal("")]),
  })
  .strict();
