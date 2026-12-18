import { prisma } from "../../database/prisma";
import type { TenantRepository } from "./tenant.types";
export const tenantRepository: TenantRepository = {
  async update(change) {
    const { count } = await prisma.rental.updateMany(change);
    return count;
  },
};
