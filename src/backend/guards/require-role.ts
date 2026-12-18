import type { Principal, Role } from "../auth/roles";
import { AppError } from "../errors/app-error";
export function requireRole(actor: Principal, role: Role) {
  if (actor.role !== role) throw new AppError("FORBIDDEN");
}
