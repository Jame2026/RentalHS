import { Prisma, type PrismaClient } from "@prisma/client";
import {
  adminTypes,
  type AdminType,
  type UserDetail,
  type UserList,
  type UserListQuery,
  type UserRow,
} from "@/shared/schemas/user-admin.schema";
import { timeZone } from "@/shared/utils/date";
import type { Principal } from "../../auth/roles";
import { AppError } from "../../errors/app-error";
import {
  assignableRoles,
  canChangeStatus,
  canEditUser,
  highestRole,
  type AdminActor,
  type ManagedUser,
} from "./user.policy";

type Db = PrismaClient | Prisma.TransactionClient;

// Role code to rank; 0 is no administrative role. Highest first in adminTypes.
const rankSql = (code: Prisma.Sql) =>
  Prisma.sql`CASE ${code} ${Prisma.join(
    adminTypes.map(
      (type, index) =>
        Prisma.sql`WHEN ${type} THEN ${adminTypes.length - index}`,
    ),
    " ",
  )} ELSE 0 END`;
const typeOfRank = (rank: number): AdminType =>
  adminTypes[adminTypes.length - rank];

const isSuperAdmin = (user: Prisma.Sql) => Prisma.sql`EXISTS (
  SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
  WHERE ur.user_id = ${user} AND r.code = 'super_admin')`;

/**
 * The users an administrator can see, each with their highest role in the
 * actor's organization: its members, and every Super Admin for a Super Admin.
 * The one definition of visibility, used for lists, details and changes.
 */
function visibleUsers(actor: AdminActor) {
  const organization = Prisma.sql`${actor.organizationId}::text`;
  const superAdmin = Prisma.sql`${actor.role === "super_admin"}::boolean`;
  return Prisma.sql`
    SELECT u.id, u.name, u.email, u.phone, u.disabled_at, u.last_login_at,
      host(u.last_login_ip) AS last_login_ip, u.pending_email,
      (u.password_hash IS NULL AND u.invited_at IS NOT NULL) AS invitation_pending,
      u.photo_key IS NOT NULL AS has_photo, u.created_at, u.updated_at,
      EXISTS (SELECT 1 FROM organization_members om
        WHERE om.user_id = u.id AND om.organization_id = ${organization}
          AND om.role = 'owner') AS organization_owner,
      GREATEST(
        COALESCE((SELECT max(${rankSql(Prisma.sql`r.code`)})
          FROM user_roles ur JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id), 0),
        COALESCE((SELECT max(${rankSql(Prisma.sql`r.code`)})
          FROM memberships m
          JOIN roles r ON r.id = m.role_id
          JOIN properties p ON p.id = m.property_id
          WHERE m.user_id = u.id AND p.organization_id = ${organization}), 0)
      )::int AS rank
    FROM users u
    WHERE EXISTS (SELECT 1 FROM organization_members om
        WHERE om.user_id = u.id AND om.organization_id = ${organization})
      OR (${superAdmin} AND ${isSuperAdmin(Prisma.sql`u.id`)})`;
}

type Raw = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  disabled_at: Date | null;
  last_login_at: Date | null;
  last_login_ip: string | null;
  pending_email: string | null;
  invitation_pending: boolean;
  has_photo: boolean;
  created_at: Date;
  updated_at: Date;
  organization_owner: boolean;
  rank: number;
};

const managed = (raw: Raw): ManagedUser => ({
  id: raw.id,
  role: typeOfRank(raw.rank),
  active: !raw.disabled_at,
  organizationOwner: raw.organization_owner,
});

function toRow(actor: AdminActor, raw: Raw): UserRow {
  const target = managed(raw);
  const status = canChangeStatus(actor, target);
  return {
    id: raw.id,
    name: raw.name ?? "",
    email: raw.email ?? "",
    phone: raw.phone ?? "",
    role: target.role,
    status: target.active ? "active" : "inactive",
    invitationPending: raw.invitation_pending,
    lastLoginAt: raw.last_login_at?.toISOString() ?? null,
    lastLoginIp: raw.last_login_ip,
    hasPhoto: raw.has_photo,
    updatedAt: raw.updated_at.toISOString(),
    can: {
      edit: canEditUser(actor, target),
      deactivate: status && target.active,
      activate: status && !target.active,
    },
  };
}

// The actor's highest role, counting property roles in their organization only.
export async function loadAdminActor(
  db: Db,
  principal: Pick<Principal, "userId" | "organizationId">,
): Promise<AdminActor> {
  const codes = await db.$queryRaw<{ code: string }[]>`
    SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id
    WHERE ur.user_id = ${principal.userId}
    UNION
    SELECT r.code FROM memberships m
    JOIN roles r ON r.id = m.role_id
    JOIN properties p ON p.id = m.property_id
    WHERE m.user_id = ${principal.userId}
      AND p.organization_id = ${principal.organizationId}::text`;
  return {
    userId: principal.userId,
    organizationId: principal.organizationId,
    role: highestRole(codes.map((row) => row.code)),
  };
}

const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");
const nowUtc = Prisma.sql`(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`;

function filters(query: UserListQuery) {
  const where: Prisma.Sql[] = [Prisma.sql`rank > 0`];
  if (query.q) {
    const pattern = "%" + escapeLike(query.q) + "%";
    where.push(Prisma.sql`(name ILIKE ${pattern} OR email ILIKE ${pattern})`);
  }
  if (query.role)
    where.push(
      Prisma.sql`rank = ${adminTypes.length - adminTypes.indexOf(query.role)}`,
    );
  if (query.status === "active") where.push(Prisma.sql`disabled_at IS NULL`);
  if (query.status === "inactive")
    where.push(Prisma.sql`disabled_at IS NOT NULL`);
  // Stored times are UTC; "today" starts at midnight in the system time zone.
  const since = {
    today: Prisma.sql`(date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE ${timeZone}) AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC'`,
    "7d": Prisma.sql`${nowUtc} - interval '7 days'`,
    "30d": Prisma.sql`${nowUtc} - interval '30 days'`,
  } as const;
  if (query.login === "never") where.push(Prisma.sql`last_login_at IS NULL`);
  else if (query.login)
    where.push(Prisma.sql`last_login_at >= ${since[query.login]}`);
  return Prisma.join(where, " AND ");
}

// Column names come from this list only, never from the request.
function ordering({ sort, dir }: UserListQuery) {
  const flip = dir === "desc";
  const by = {
    name: `lower(coalesce(nullif(name, ''), email)) ${flip ? "DESC" : "ASC"}`,
    role: `rank ${flip ? "ASC" : "DESC"}`,
    status: `(disabled_at IS NOT NULL) ${flip ? "DESC" : "ASC"}`,
    lastLogin: `last_login_at ${flip ? "DESC" : "ASC"} NULLS LAST`,
  }[sort];
  return Prisma.raw(
    `${by}, lower(coalesce(nullif(name, ''), email)) ASC, id ASC`,
  );
}

export async function listUsers(
  db: Db,
  actor: AdminActor,
  query: UserListQuery,
): Promise<UserList> {
  const scoped = visibleUsers(actor);
  const count = async (where: Prisma.Sql) =>
    (
      await db.$queryRaw<{ total: number }[]>`
        WITH scoped AS (${scoped})
        SELECT count(*)::int AS total FROM scoped WHERE ${where}`
    )[0].total;
  const total = await count(filters(query));
  const existing = new Set(
    (await db.role.findMany({ select: { code: true } })).map((r) => r.code),
  );
  // A page past the end shows the last page.
  const page = Math.min(query.page, Math.max(1, Math.ceil(total / query.size)));
  const raws = await db.$queryRaw<Raw[]>`
    WITH scoped AS (${scoped})
    SELECT * FROM scoped WHERE ${filters(query)}
    ORDER BY ${ordering(query)}
    LIMIT ${query.size} OFFSET ${(page - 1) * query.size}`;
  return {
    rows: raws.map((raw) => toRow(actor, raw)),
    total,
    page,
    size: query.size,
    empty: total === 0 && (await count(Prisma.sql`rank > 0`)) === 0,
    // Only roles that exist in the roles table; none are created here.
    roles: assignableRoles(actor).filter((role) => existing.has(role)),
    me: actor.userId,
  };
}

// One visible user with a role, or NOT_FOUND. Never reveals other users.
export async function findManaged(db: Db, actor: AdminActor, id: string) {
  const [raw] = await db.$queryRaw<Raw[]>`
    WITH scoped AS (${visibleUsers(actor)})
    SELECT * FROM scoped WHERE id = ${id} AND rank > 0`;
  if (!raw) throw new AppError("NOT_FOUND");
  return { raw, user: managed(raw), row: toRow(actor, raw) };
}

// Locks every active Super Admin, so two of them cannot remove each other.
export async function lockActiveSuperAdmins(db: Db) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT u.id FROM users u
    WHERE u.disabled_at IS NULL AND ${isSuperAdmin(Prisma.sql`u.id`)}
    ORDER BY u.id FOR UPDATE`;
  return rows.length;
}

export async function userDetail(
  db: Db,
  actor: AdminActor,
  id: string,
): Promise<UserDetail> {
  const { raw, row } = await findManaged(db, actor, id);
  const activity = await db.auditLog.findMany({
    where: { OR: [{ userId: id }, { entity: "user", entityId: id }] },
    select: { id: true, action: true, createdAt: true, userId: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 15,
  });
  return {
    ...row,
    createdAt: raw.created_at.toISOString(),
    pendingEmail: raw.pending_email,
    activity: activity.map((entry) => ({
      id: entry.id,
      action: entry.action,
      createdAt: entry.createdAt.toISOString(),
      bySelf: entry.userId === id,
    })),
  };
}
