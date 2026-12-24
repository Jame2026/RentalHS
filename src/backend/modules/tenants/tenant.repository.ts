import { rentals } from "../rooms/room.repository";
import type { TenantRepository } from "./tenant.types";

// Writes stay limited to the caller's properties while the room is locked.
export function tenantRepository(
  propertyIds: readonly string[],
  userId: string,
): TenantRepository {
  return {
    async update(change) {
      return rentals.changeTenant(change, propertyIds, userId);
    },
  };
}
