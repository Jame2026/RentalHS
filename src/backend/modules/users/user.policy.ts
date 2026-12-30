import type { AdminType } from "@/shared/schemas/user-admin.schema";
import { AppError } from "../../errors/app-error.ts";

// The signed-in administrator: their organization and highest role there.
export type AdminActor = {
  userId: string;
  organizationId: string | null;
  role: AdminType | null;
};

// The user being managed, as the actor's organization sees them.
// organizationOwner is the account holder of the actor's organization;
// otherOrganization marks a user outside it, whom only a Super Admin sees.
// A null role is an account without one.
export type ManagedUser = {
  id: string;
  role: AdminType | null;
  active: boolean;
  organizationOwner: boolean;
  otherOrganization: boolean;
};

export type UserChange = { role?: AdminType | null; active?: boolean };

const rank: Record<AdminType, number> = {
  super_admin: 4,
  owner: 3,
  manager: 2,
  staff: 1,
};

export const highestRole = (roles: Iterable<string>): AdminType | null => {
  let best: AdminType | null = null;
  for (const role of roles)
    if (role in rank && (!best || rank[role as AdminType] > rank[best]))
      best = role as AdminType;
  return best;
};

// Super Admins and organization owners administer users.
export const canOpenUsers = (actor: AdminActor) =>
  actor.role === "super_admin" || actor.role === "owner";

// Owners hand out roles up to their own. Only a Super Admin creates another
// Super Admin. Property roles need an organization to hold the properties.
export function assignableRoles(actor: AdminActor): AdminType[] {
  if (!canOpenUsers(actor)) return [];
  const propertyRoles: AdminType[] = actor.organizationId
    ? ["owner", "manager", "staff"]
    : [];
  return actor.role === "super_admin"
    ? ["super_admin", ...propertyRoles]
    : propertyRoles;
}

// Only a Super Admin edits, activates or deactivates another Super Admin, or
// the organization's account holder, so a co-owner cannot lock them out.
export const canEditUser = (actor: AdminActor, target: ManagedUser) =>
  canOpenUsers(actor) &&
  (actor.role === "super_admin" ||
    actor.userId === target.id ||
    (target.role !== "super_admin" && !target.organizationOwner));

export const canChangeStatus = (actor: AdminActor, target: ManagedUser) =>
  canEditUser(actor, target) && actor.userId !== target.id;

// Roles are given in the actor's organization, so changing this user's role
// would bring them into it. Super Admin is a platform role and can change.
export const hasFixedRole = (target: ManagedUser) =>
  target.otherOrganization && target.role !== "super_admin";

/**
 * Throws unless the actor may make this change. activeSuperAdmins counts the
 * active Super Admins, the target included; the caller reads it under lock.
 */
export function checkUserChange(
  actor: AdminActor,
  target: ManagedUser,
  change: UserChange,
  activeSuperAdmins: number,
) {
  if (!canEditUser(actor, target)) throw new AppError("FORBIDDEN");
  const self = actor.userId === target.id;
  const roleChanges = change.role !== undefined && change.role !== target.role;
  if (
    roleChanges &&
    (self ||
      hasFixedRole(target) ||
      !change.role ||
      !assignableRoles(actor).includes(change.role))
  )
    throw new AppError("FORBIDDEN");
  if (change.active === false && self) throw new AppError("FORBIDDEN");
  const losesSuperAdmin =
    target.role === "super_admin" &&
    target.active &&
    (change.active === false || roleChanges);
  if (losesSuperAdmin && activeSuperAdmins <= 1) throw new AppError("CONFLICT");
}
