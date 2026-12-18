import type { Principal } from "../auth/roles";
import { AppError } from "../errors/app-error";
export function requirePropertyAccess(actor: Principal, propertyId: string) {
  if (actor.propertyId !== propertyId) throw new AppError("FORBIDDEN");
}
