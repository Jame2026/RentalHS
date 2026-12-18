import { permissions, type Permission } from "./permissions";
import type { Principal } from "./roles";
export function authorize(actor: Principal, permission: Permission) {
  return permissions[actor.role].includes(permission);
}
