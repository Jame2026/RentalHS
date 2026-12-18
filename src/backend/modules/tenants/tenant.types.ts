export type { TenantChange } from "../../../shared/schemas/tenant.schema.ts";
export type TenantUpdate = {
  where: { id: string; tenant: string };
  data: { tenant: string };
};
export type TenantRepository = {
  update: (change: TenantUpdate) => Promise<number>;
};
