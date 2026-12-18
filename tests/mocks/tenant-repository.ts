import type { Rental } from "../../src/shared/schemas/room.schema.ts";
import type { TenantRepository } from "../../src/backend/modules/tenants/tenant.types.ts";

export function mockTenantRepository(initial: Rental[]) {
  const rows = structuredClone(initial);
  const repository: TenantRepository = {
    async update({ where, data }) {
      const row = rows.find(
        (r) => r.id === where.id && r.tenant === where.tenant,
      );
      if (!row) return 0;
      row.tenant = data.tenant;
      return 1;
    },
  };
  return { rows, repository };
}
