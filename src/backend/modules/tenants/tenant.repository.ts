import { rentals } from "../rooms/room.repository";
import type { TenantRepository } from "./tenant.types";
export const tenantRepository: TenantRepository = {
  async update(change) {
    return rentals.changeTenant(change);
  },
};
