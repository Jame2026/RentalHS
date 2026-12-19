import { AppError } from "../../errors/app-error";
import { requireScope } from "../../guards/require-permission";
import type { Permission } from "../../auth/permissions";
import { rentals } from "../rooms/room.repository";

// Resolves the caller's properties for the permission and confirms the room
// lies within them. Rooms in other properties are reported as absent (404).
export async function requireRoomAccess(permission: Permission, id: string) {
  const propertyIds = await requireScope(permission);
  const room = await rentals.find(id, propertyIds);
  if (!room) throw new AppError("NOT_FOUND");
  return { room, propertyIds };
}
