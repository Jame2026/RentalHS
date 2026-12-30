import { Prisma, type PrismaClient } from "@prisma/client";
import {
  maxUserPhotoBytes,
  userPhotoTypes,
  type AdminType,
  type UserInput,
  type UserUpdate,
  type UserSaveResult,
} from "@/shared/schemas/user-admin.schema";
import { hashPassword } from "../../auth/password";
import { AppError } from "../../errors/app-error";
import {
  deleteFile,
  readStoredFile,
  saveFile,
} from "../../integrations/storage/private-files";
import { detectType } from "../contracts/contract.documents";
import {
  digest,
  lockUser,
  revokeAll,
  secret,
  throttle,
} from "../auth/security";
import {
  logActivity,
  type ActivityEvent,
} from "../audit-logs/activity.service";
import { deliverLink, type AccountLink } from "./user.mail";
import {
  assignableRoles,
  checkUserChange,
  type AdminActor,
} from "./user.policy";
import { findManaged, lockActiveSuperAdmins } from "./user.repository";

type Tx = Prisma.TransactionClient;
type TokenKind = "invite" | "email" | "reset";

const hour = 60 * 60 * 1000;
const lifetime: Record<TokenKind, number> = {
  invite: 48 * hour,
  email: 24 * hour,
  reset: hour,
};

// Email limits: per user, and per administrator across all users.
async function limitMail(actor: AdminActor, userId: string) {
  if (
    !(await throttle("user-mail", userId, 3, 3600)) ||
    !(await throttle("user-mail-by", actor.userId, 30, 3600))
  )
    throw new AppError("TOO_MANY_REQUESTS");
}

// Replaces any earlier link of the same kind. Only the hash is stored.
export async function issueToken(tx: Tx, kind: TokenKind, userId: string) {
  const token = secret();
  const identifier = kind + ":" + userId;
  const expires = new Date(Date.now() + lifetime[kind]);
  await tx.verificationToken.deleteMany({ where: { identifier } });
  await tx.verificationToken.create({
    data: { identifier, token: digest(token), expires },
  });
  return { token, expires };
}

// A valid, unexpired link of this kind, consumed. The user ID comes from the
// stored identifier, never from the request.
async function claimToken(tx: Tx, kind: TokenKind, token: string) {
  const entry = await tx.verificationToken.findUnique({
    where: { token: digest(token) },
  });
  if (!entry?.identifier.startsWith(kind + ":") || entry.expires <= new Date())
    throw new AppError("INVALID_INPUT");
  const userId = entry.identifier.slice(kind.length + 1);
  if (!(await lockUser(tx, userId))) throw new AppError("INVALID_INPUT");
  const claimed = await tx.verificationToken.deleteMany({
    where: { token: entry.token, expires: { gt: new Date() } },
  });
  if (claimed.count !== 1) throw new AppError("INVALID_INPUT");
  return userId;
}

const audit = (
  tx: Tx,
  actorId: string,
  action: string,
  userId: string,
  metadata?: Prisma.InputJsonValue,
) =>
  tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      entity: "user",
      entityId: userId,
      metadata,
    },
  });

// Keep the existing user details timeline alongside the scoped activity history.
async function adminActivity(
  tx: Tx,
  actor: AdminActor,
  recordId: string,
  action: string,
  changes: Pick<ActivityEvent, "before" | "after" | "reason"> = {},
  metadata?: Prisma.InputJsonValue,
) {
  await audit(tx, actor.userId, action, recordId, metadata);
  await logActivity(tx, {
    actorId: actor.userId,
    organizationId: actor.organizationId,
    recordId,
    action,
    ...changes,
  });
}

const emailTaken = async (tx: Tx, email: string, except?: string) =>
  !!(await tx.user.findFirst({
    where: {
      email: { equals: email, mode: "insensitive" },
      ...(except ? { id: { not: except } } : {}),
    },
    select: { id: true },
  }));

/**
 * Gives the user one role. Super Admin is a platform role; the others are
 * property roles on every property of the actor's organization. Super Admins
 * also run those properties as owners. The organization's account holder
 * keeps that standing.
 */
async function assignRole(
  tx: Tx,
  actor: AdminActor,
  userId: string,
  role: AdminType,
) {
  const roleIds = Object.fromEntries(
    (await tx.role.findMany({ select: { id: true, code: true } })).map(
      (row) => [row.code, row.id],
    ),
  );
  const propertyRole = role === "super_admin" ? "owner" : role;
  // Roles come from the roles table and are never created here.
  if (!roleIds[role] || !roleIds[propertyRole])
    throw new AppError("INVALID_INPUT");
  await tx.userRole.deleteMany({
    where: {
      userId,
      role: { code: { in: ["super_admin", "owner", "manager", "staff"] } },
    },
  });
  await tx.userRole.create({ data: { userId, roleId: roleIds[role] } });
  const organizationId = actor.organizationId;
  if (!organizationId) return;
  const level = role === "manager" || role === "staff" ? "member" : "admin";
  const member = await tx.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
  if (!member)
    await tx.organizationMember.create({
      data: { organizationId, userId, role: level },
    });
  else if (member.role !== "owner")
    await tx.organizationMember.update({
      where: { organizationId_userId: { organizationId, userId } },
      data: { role: level },
    });
  const properties = await tx.property.findMany({
    where: { organizationId },
    select: { id: true },
  });
  await tx.membership.deleteMany({
    where: { userId, property: { organizationId } },
  });
  await tx.membership.createMany({
    data: properties.map((property) => ({
      userId,
      propertyId: property.id,
      roleId: roleIds[propertyRole],
    })),
  });
}

// Checks the real type and size, then stores the photo outside the web root.
async function storePhoto(bytes: Uint8Array | null) {
  if (!bytes) return null;
  const type = detectType(bytes)?.type;
  if (
    !type ||
    !(userPhotoTypes as readonly string[]).includes(type) ||
    bytes.length > maxUserPhotoBytes
  )
    throw new AppError("INVALID_INPUT");
  return { photoKey: await saveFile("users", bytes), photoType: type };
}

const unique = async <T>(run: () => Promise<T>) => {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new AppError("CONFLICT");
    throw error;
  }
};

export type SaveOptions = { locale: string; photo: Uint8Array | null };

export async function createUser(
  db: PrismaClient,
  actor: AdminActor,
  input: UserInput,
  { locale, photo }: SaveOptions,
): Promise<UserSaveResult> {
  if (!assignableRoles(actor).includes(input.role))
    throw new AppError("FORBIDDEN");
  await limitMail(actor, input.email);
  const stored = await storePhoto(photo);
  try {
    const { id, link } = await unique(() =>
      db.$transaction(async (tx) => {
        if (await emailTaken(tx, input.email)) throw new AppError("CONFLICT");
        const user = await tx.user.create({
          data: {
            name: input.name,
            email: input.email,
            phone: input.phone || null,
            invitedAt: new Date(),
            ...stored,
          },
        });
        await assignRole(tx, actor, user.id, input.role);
        const issued = await issueToken(tx, "invite", user.id);
        await adminActivity(
          tx,
          actor,
          user.id,
          "user.create",
          {
            after: { role: input.role, active: true },
          },
          { role: input.role },
        );
        await adminActivity(tx, actor, user.id, "user.invite");
        return {
          id: user.id,
          link: {
            kind: "invite" as const,
            to: input.email,
            name: input.name,
            locale,
            ...issued,
          },
        };
      }),
    );
    return { id, delivery: await deliverLink(link) };
  } catch (error) {
    if (stored) await deleteFile(stored.photoKey);
    throw error;
  }
}

export async function updateUser(
  db: PrismaClient,
  actor: AdminActor,
  id: string,
  input: UserUpdate,
  { locale, photo }: SaveOptions,
): Promise<UserSaveResult> {
  const stored = await storePhoto(photo);
  let oldPhoto: string | null = null;
  try {
    const result = await unique(() =>
      db.$transaction(async (tx) => {
        const superAdmins = await lockActiveSuperAdmins(tx);
        if (!(await lockUser(tx, id))) throw new AppError("NOT_FOUND");
        const { user: target } = await findManaged(tx, actor, id);
        checkUserChange(actor, target, { role: input.role }, superAdmins);
        const newRole = input.role !== target.role ? input.role : null;
        if (newRole && !input.reason) throw new AppError("INVALID_INPUT");
        const current = await tx.user.findUniqueOrThrow({ where: { id } });
        const changed: string[] = (["name", "phone"] as const).filter(
          (field) => (current[field] ?? "") !== input[field],
        );
        const data: Prisma.UserUpdateInput = {
          name: input.name,
          phone: input.phone || null,
        };
        if (stored || (input.removePhoto && current.photoKey)) {
          oldPhoto = current.photoKey;
          data.photoKey = stored?.photoKey ?? null;
          data.photoType = stored?.photoType ?? null;
          changed.push("photo");
        }
        let link: AccountLink | null = null;
        const newEmail =
          input.email.toLowerCase() !== current.email?.toLowerCase() &&
          input.email.toLowerCase() !== current.pendingEmail?.toLowerCase();
        if (newEmail) {
          if (await emailTaken(tx, input.email, id))
            throw new AppError("CONFLICT");
          await limitMail(actor, id);
          // A pending invitation simply moves to the new address. An active
          // account keeps its address until the new one is confirmed.
          const pending = !current.passwordHash && !!current.invitedAt;
          if (pending) {
            data.email = input.email;
            data.pendingEmail = null;
            data.invitedAt = new Date();
          } else data.pendingEmail = input.email;
          const issued = await issueToken(tx, pending ? "invite" : "email", id);
          link = {
            kind: pending ? "invite" : "email",
            to: input.email,
            name: input.name,
            locale,
            ...issued,
          };
          await adminActivity(
            tx,
            actor,
            id,
            pending ? "user.invite" : "user.email.request",
          );
          changed.push(pending ? "email" : "pendingEmail");
        }
        if (changed.length) {
          await tx.user.update({ where: { id }, data });
          // Only phone is maskable; use change markers for private fields.
          const markers = Object.fromEntries(
            changed
              .filter((field) => field !== "phone")
              .map((field) => [field, true]),
          );
          await adminActivity(
            tx,
            actor,
            id,
            "user.update",
            {
              before: { phone: current.phone },
              after: { phone: input.phone || null, ...markers },
            },
            { fields: changed },
          );
        }
        if (newRole) {
          await assignRole(tx, actor, id, newRole);
          await adminActivity(
            tx,
            actor,
            id,
            "user.role.change",
            {
              before: { role: target.role },
              after: { role: newRole },
              reason: input.reason,
            },
            { from: target.role, to: newRole },
          );
        }
        return link;
      }),
    );
    if (oldPhoto) await deleteFile(oldPhoto);
    return { id, delivery: result ? await deliverLink(result) : null };
  } catch (error) {
    if (stored) await deleteFile(stored.photoKey);
    throw error;
  }
}

// Deactivating ends every session and voids every link, and keeps all of the
// user's records. Activating lets them sign in again with their password.
export async function setUserActive(
  db: PrismaClient,
  actor: AdminActor,
  id: string,
  active: boolean,
) {
  await db.$transaction(async (tx) => {
    const superAdmins = await lockActiveSuperAdmins(tx);
    if (!(await lockUser(tx, id))) throw new AppError("NOT_FOUND");
    const { user: target } = await findManaged(tx, actor, id);
    if (actor.userId === target.id) throw new AppError("FORBIDDEN");
    checkUserChange(actor, target, { active }, superAdmins);
    if (target.active === active) return;
    await tx.user.update({
      where: { id },
      data: { disabledAt: active ? null : new Date() },
    });
    if (!active) await revokeAll(tx, id);
    await adminActivity(
      tx,
      actor,
      id,
      active ? "user.activate" : "user.deactivate",
      {
        before: { active: target.active },
        after: { active },
      },
    );
  });
}

// A fresh invitation link for a user who has not set a password yet.
export async function resendInvitation(
  db: PrismaClient,
  actor: AdminActor,
  id: string,
  locale: string,
) {
  await limitMail(actor, id);
  const link = await db.$transaction(async (tx) => {
    if (!(await lockUser(tx, id))) throw new AppError("NOT_FOUND");
    const { user: target, raw } = await findManaged(tx, actor, id);
    checkUserChange(actor, target, {}, Infinity);
    if (!raw.invitation_pending || !target.active || !raw.email)
      throw new AppError("CONFLICT");
    await tx.user.update({ where: { id }, data: { invitedAt: new Date() } });
    const issued = await issueToken(tx, "invite", id);
    await adminActivity(tx, actor, id, "user.invite");
    const link: AccountLink = {
      kind: "invite",
      to: raw.email,
      name: raw.name ?? "",
      locale,
      ...issued,
    };
    return link;
  });
  return deliverLink(link);
}

// A reset link for an active user who already has a password.
export async function sendPasswordReset(
  db: PrismaClient,
  actor: AdminActor,
  id: string,
  locale: string,
) {
  await limitMail(actor, id);
  const link = await db.$transaction(async (tx) => {
    if (!(await lockUser(tx, id))) throw new AppError("NOT_FOUND");
    const { user: target, raw } = await findManaged(tx, actor, id);
    checkUserChange(actor, target, {}, Infinity);
    const user = await tx.user.findUniqueOrThrow({ where: { id } });
    if (
      raw.invitation_pending ||
      !target.active ||
      !user.email ||
      !user.emailVerified
    )
      throw new AppError("CONFLICT");
    const issued = await issueToken(tx, "reset", id);
    await adminActivity(tx, actor, id, "user.password.reset");
    const link: AccountLink = {
      kind: "reset",
      to: user.email,
      name: user.name ?? "",
      locale,
      ...issued,
    };
    return link;
  });
  return deliverLink(link);
}

// The invited user sets their password. Receiving the link proves the email.
export async function acceptInvitation(
  db: PrismaClient,
  token: string,
  password: string,
) {
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    const userId = await claimToken(tx, "invite", token);
    const accepted = await tx.user.updateMany({
      where: { id: userId, disabledAt: null, passwordHash: null },
      data: { passwordHash, emailVerified: new Date() },
    });
    if (accepted.count !== 1) throw new AppError("INVALID_INPUT");
    await audit(tx, userId, "user.invite.accept", userId);
    await logActivity(tx, {
      actorId: userId,
      action: "user.invite.accept",
      recordId: userId,
    });
  });
}

// The user confirms the new address an administrator entered.
export async function confirmEmail(db: PrismaClient, token: string) {
  await db.$transaction(async (tx) => {
    const userId = await claimToken(tx, "email", token);
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.pendingEmail || user.disabledAt)
      throw new AppError("INVALID_INPUT");
    if (await emailTaken(tx, user.pendingEmail, userId))
      throw new AppError("CONFLICT");
    await tx.user.update({
      where: { id: userId },
      data: {
        email: user.pendingEmail,
        pendingEmail: null,
        emailVerified: new Date(),
      },
    });
    // A reset link sent to the old address no longer applies.
    await tx.verificationToken.deleteMany({
      where: { identifier: "reset:" + userId },
    });
    await audit(tx, userId, "user.email.confirm", userId);
    await logActivity(tx, {
      actorId: userId,
      action: "user.email.confirm",
      recordId: userId,
    });
  });
}

export async function userPhoto(
  db: PrismaClient,
  actor: AdminActor,
  id: string,
) {
  await findManaged(db, actor, id);
  const user = await db.user.findUniqueOrThrow({
    where: { id },
    select: { photoKey: true, photoType: true },
  });
  if (!user.photoKey || !user.photoType) throw new AppError("NOT_FOUND");
  return { bytes: await readStoredFile(user.photoKey), type: user.photoType };
}
