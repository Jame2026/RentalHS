import type { z } from "zod";
import type { tenantChange } from "../../../shared/tenant.ts";
export type TenantChange = z.infer<typeof tenantChange>;
export type TenantUpdate = {
  where: { id: string; tenant: string };
  data: { tenant: string };
};
export type TenantRepository = {
  update: (change: TenantUpdate) => Promise<number>;
};
