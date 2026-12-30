import type { Prisma, PrismaClient } from "@prisma/client";
import { AppError } from "../../errors/app-error.ts";
import { normalizeIp } from "../../lib/client-ip.ts";
import { clientAddress, currentRequest } from "../../server/request-context.ts";
import { lockUser } from "../auth/security.ts";
import { highestRole } from "../users/user.policy.ts";
import { activityChanges, messageValues } from "./activity.values.ts";

type Tx = Prisma.TransactionClient;
type Fields = Record<string, unknown>;

export type ActivityEvent = {
  actorId: string | null;
  action: string;
  organizationId?: string | null;
  propertyId?: string | null;
  recordId?: string | null;
  messageValues?: Fields;
  before?: Fields;
  after?: Fields;
  reason?: string | null;
};

export type AuthActivityEvent = {
  action: "auth.sign_in" | "auth.sign_in.failed" | "auth.sign_out";
  matchedUserId: string | null;
};

function device() {
  const agent = currentRequest()?.headers.get("user-agent");
  if (!agent) return null;
  if (/Edg(?:e|A|iOS)?\//i.test(agent)) return "Edge";
  if (/OPR\//i.test(agent)) return "Opera";
  if (/(Firefox|FxiOS)\//i.test(agent)) return "Firefox";
  if (/(Chrome|CriOS)\//i.test(agent)) return "Chrome";
  if (/Safari\//i.test(agent)) return "Safari";
  return "Other";
}

function metadata(action: string) {
  return {
    action,
    section: action.split(".", 1)[0],
    messageKey: action,
    ipAddress: normalizeIp(clientAddress()),
    userAgent: device(),
  };
}

async function scopedOrganization(tx: Tx, event: ActivityEvent) {
  const { propertyId, organizationId } = event;
  if (propertyId == null) return organizationId ?? null;
  const property = await tx.property.findUniqueOrThrow({
    where: { id: propertyId },
    select: { organizationId: true },
  });
  if (organizationId != null && property.organizationId !== organizationId)
    throw new AppError("FORBIDDEN");
  return property.organizationId;
}

const roleSelect = { role: { select: { code: true } } } as const;

async function snapshot(
  tx: Tx,
  userId: string,
  organizationId: string | null,
  propertyId?: string | null,
) {
  const user = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      name: true,
      roles: { select: roleSelect },
      organizations: {
        where: organizationId == null ? {} : { organizationId },
        select: { organizationId: true, role: true },
        take: 2,
      },
      memberships: {
        where: { propertyId: propertyId ?? { in: [] } },
        select: roleSelect,
      },
    },
  });
  // Without an explicit scope, don't attribute a multi-organization login to an arbitrary business.
  const organization =
    organizationId == null
      ? user.organizations.length === 1
        ? user.organizations[0]
        : null
      : user.organizations.find(
          (item) => item.organizationId === organizationId,
        );
  const globalRole = highestRole(user.roles.map(({ role }) => role.code));
  if (organizationId != null && !organization && globalRole !== "super_admin")
    throw new AppError("FORBIDDEN");
  const propertyRole =
    propertyId == null ? null : user.memberships[0]?.role.code;
  return {
    userId,
    userName: user.name,
    userRole: propertyRole ?? globalRole ?? organization?.role ?? null,
    organizationId: organizationId ?? organization?.organizationId ?? null,
  };
}

// Persist stable codes only. Labels live in both common.json catalogs.
const reasonCodes = new Set(["correction", "duplicate"]);
const financialReversal =
  /^(payment|invoice|deposit|ledger|receipt)\.(void|voided|reverse|reversed|reversal)$/;
const requiresReason = new Set([
  "payment.void",
  "invoice.void",
  "deposit.voided",
  "deposit.forfeited",
  "user.role.change",
]);
const importantActions = new Set([
  "deposit.refunded",
  "user.create",
  "user.activate",
  "user.deactivate",
]);
const rateOrFee =
  /^(exchangeRate|electricityRate|waterRate|trashFee|wifiFee|motorbikeFee|carFee|commonFee|lateFeeType|lateFeeValue)(Override)?$/;

function policy(event: ActivityEvent, table: string, fields: string[]) {
  const reversal = financialReversal.test(event.action);
  if (reversal && !event.recordId?.trim()) throw new AppError("INVALID_INPUT");
  const roleChanged =
    event.action === "user.update" &&
    fields.some((key) => ["role", "roleId", "roles"].includes(key));
  const mandatory = requiresReason.has(event.action) || roleChanged;
  const input = event.reason?.trim();
  if (mandatory && !input) throw new AppError("INVALID_INPUT");
  const reason =
    input && reasonCodes.has(input) ? input : mandatory ? "redacted" : null;
  const isImportant =
    reversal ||
    mandatory ||
    importantActions.has(event.action) ||
    event.action.split(".").includes("export") ||
    ["exchange_rate", "utility_rate", "fee"].includes(table) ||
    (["property", "contract", "room"].includes(table) &&
      fields.some((key) => rateOrFee.test(key)));
  return { reason, isImportant };
}

/** Use the business transaction: an audit write failure must abort the mutation. */
export async function logActivity(tx: Tx, event: ActivityEvent): Promise<void> {
  if (
    !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(event.action) ||
    event.action.startsWith("auth.")
  )
    throw new AppError("INVALID_INPUT");
  const info = metadata(event.action);
  const changes = activityChanges(info.section, event.before, event.after);
  const fields = Object.keys(changes);
  if (
    event.action.endsWith(".update") &&
    (event.before || event.after) &&
    !fields.length
  )
    return;
  const flags = policy(event, info.section, fields);
  const organizationId = await scopedOrganization(tx, event);
  const actor =
    event.actorId === null
      ? { userId: null, userName: "System", userRole: null, organizationId }
      : await snapshot(tx, event.actorId, organizationId, event.propertyId);
  await tx.activityLog.create({
    data: {
      ...info,
      ...actor,
      ...flags,
      propertyId: event.propertyId ?? null,
      recordType: info.section,
      recordId: event.recordId ?? null,
      messageValues: messageValues(event.messageValues),
      changes: fields.length ? changes : undefined,
    },
  });
}

async function writeAuth(tx: Tx, { action, matchedUserId }: AuthActivityEvent) {
  const failed = action === "auth.sign_in.failed" && matchedUserId !== null;
  // Serialize per account and start the window only after acquiring the lock.
  if (failed && !(await lockUser(tx, matchedUserId))) return;
  const createdAt = new Date();
  const actor =
    matchedUserId === null
      ? { userId: null, userName: null, userRole: null, organizationId: null }
      : await snapshot(tx, matchedUserId, null);
  let isImportant = false;
  if (failed) {
    const where = {
      userId: matchedUserId,
      action,
      createdAt: {
        gte: new Date(createdAt.getTime() - 600_000),
        lte: createdAt,
      },
    };
    isImportant = (await tx.activityLog.count({ where })) >= 2;
  }
  await tx.activityLog.create({
    data: {
      ...metadata(action),
      ...actor,
      createdAt,
      isImportant,
      messageValues: {},
    },
  });
}

/** Auth is best-effort. Never accept the attempted identifier or a caller-supplied scope. */
export async function logAuthActivity(
  db: PrismaClient,
  event: AuthActivityEvent,
): Promise<void> {
  try {
    await db.$transaction((tx) => writeAuth(tx, event), {
      isolationLevel: "ReadCommitted",
    });
  } catch {
    // A logging failure must not affect sign-in or expose attempted credentials.
  }
}
