import type { Prisma, PrismaClient } from "@prisma/client";
import type { NotificationLogQuery } from "@/shared/schemas/notification-log.schema";
import type {
  NotificationLogDetail,
  NotificationLogList,
  NotificationLogRow,
  NotificationLogStats,
} from "@/shared/types/notification-log.types";
import { maskContact } from "@/shared/utils/contact-mask";
import { AppError } from "../../errors/app-error";

export const NOTIFICATION_PAGE_SIZE = 25;
const PHNOM_PENH_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Returns the UTC start and exclusive end instants for a YYYY-MM-DD day in
 * Asia/Phnom_Penh (UTC+07:00, no DST).
 */
function phnomPenhDayStart(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - PHNOM_PENH_OFFSET_MS);
}

function phnomPenhNextDayStart(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0) - PHNOM_PENH_OFFSET_MS);
}

/**
 * Start and exclusive end UTC bounds of the current month in Asia/Phnom_Penh.
 */
export function currentPhnomPenhMonthBounds(now: Date = new Date()): {
  start: Date;
  end: Date;
} {
  const local = new Date(now.getTime() + PHNOM_PENH_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  return {
    start: new Date(Date.UTC(year, month, 1, 0, 0, 0) - PHNOM_PENH_OFFSET_MS),
    end: new Date(Date.UTC(year, month + 1, 1, 0, 0, 0) - PHNOM_PENH_OFFSET_MS),
  };
}

export type NotificationViewOptions = {
  canSend: boolean;
  canViewTechnicalError: boolean;
  contactsMasked: boolean;
  ownerPropertyIds: ReadonlySet<string>;
};

const rowSelect = {
  id: true,
  propertyId: true,
  property: { select: { name: true } },
  tenantId: true,
  tenant: { select: { name: true, nameKm: true } },
  roomId: true,
  room: { select: { unit: true } },
  contractId: true,
  type: true,
  channel: true,
  contact: true,
  language: true,
  status: true,
  failureCode: true,
  relatedType: true,
  relatedId: true,
  attemptCount: true,
  scheduledAt: true,
  sentAt: true,
  createdAt: true,
} satisfies Prisma.NotificationLogSelect;

type SelectedRow = Prisma.NotificationLogGetPayload<{ select: typeof rowSelect }>;

function toRow(row: SelectedRow, contactsMasked: boolean): NotificationLogRow {
  return {
    id: row.id,
    propertyId: row.propertyId,
    propertyName: row.property.name,
    tenantId: row.tenantId,
    tenantName: row.tenant.name,
    tenantNameKm: row.tenant.nameKm,
    roomId: row.roomId,
    roomUnit: row.room?.unit ?? null,
    contractId: row.contractId,
    type: row.type,
    channel: row.channel,
    contact: contactsMasked ? maskContact(row.channel, row.contact) : row.contact,
    language: row.language,
    status: row.status,
    failureCode: row.failureCode,
    relatedType: row.relatedType,
    relatedId: row.relatedId,
    attemptCount: row.attemptCount,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function buildNotificationWhere(
  propertyIds: string[],
  query: NotificationLogQuery,
): Prisma.NotificationLogWhereInput {
  const where: Prisma.NotificationLogWhereInput = {
    propertyId: query.propertyId
      ? query.propertyId
      : { in: propertyIds },
  };
  if (query.type) where.type = query.type;
  if (query.channel) where.channel = query.channel;
  if (query.status) where.status = query.status;
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: phnomPenhDayStart(query.from) } : {}),
      ...(query.to ? { lt: phnomPenhNextDayStart(query.to) } : {}),
    };
  }
  if (query.q) {
    const q = query.q.trim();
    if (q) {
      where.OR = [
        { tenant: { name: { contains: q, mode: "insensitive" } } },
        { tenant: { nameKm: { contains: q, mode: "insensitive" } } },
        { room: { unit: { contains: q, mode: "insensitive" } } },
      ];
    }
  }
  return where;
}

export async function listNotificationLogs(
  db: PrismaClient,
  propertyIds: string[],
  query: NotificationLogQuery,
  options: NotificationViewOptions,
  channels: NotificationLogList["channels"],
): Promise<NotificationLogList> {
  const where = buildNotificationWhere(propertyIds, query);
  const failedWhere: Prisma.NotificationLogWhereInput = {
    ...where,
    status: "failed",
  };
  const { start, end } = currentPhnomPenhMonthBounds();
  const monthScope: Prisma.NotificationLogWhereInput = {
    propertyId: query.propertyId ? query.propertyId : { in: propertyIds },
    createdAt: { gte: start, lt: end },
  };

  const skip = (query.page - 1) * NOTIFICATION_PAGE_SIZE;

  const [rows, total, failedCount, grouped] = await Promise.all([
    db.notificationLog.findMany({
      where,
      select: rowSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: NOTIFICATION_PAGE_SIZE,
    }),
    db.notificationLog.count({ where }),
    db.notificationLog.count({ where: failedWhere }),
    db.notificationLog.groupBy({
      by: ["status"],
      where: monthScope,
      _count: { _all: true },
    }),
  ]);

  const stats: NotificationLogStats = {
    total: 0,
    sent: 0,
    failed: 0,
    waiting: 0,
  };
  for (const item of grouped) {
    const count = item._count._all;
    stats.total += count;
    if (item.status === "sent") stats.sent = count;
    else if (item.status === "failed") stats.failed = count;
    else if (item.status === "waiting") stats.waiting = count;
  }

  let selected: NotificationLogDetail | null = null;
  if (query.selected) {
    selected = await findNotificationLogOrNull(
      db,
      propertyIds,
      query.selected,
      options,
    );
  } else if (rows.length > 0) {
    selected = await findNotificationLogOrNull(
      db,
      propertyIds,
      rows[0].id,
      options,
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / NOTIFICATION_PAGE_SIZE));

  return {
    rows: rows.map((row) => toRow(row, options.contactsMasked)),
    total,
    page: query.page,
    pageSize: NOTIFICATION_PAGE_SIZE,
    totalPages,
    stats,
    failedCount,
    channels,
    permissions: {
      canSend: options.canSend,
      canViewTechnicalError: options.canViewTechnicalError,
      contactsMasked: options.contactsMasked,
    },
    selected,
  };
}

async function findNotificationLogOrNull(
  db: PrismaClient,
  propertyIds: string[],
  id: string,
  options: NotificationViewOptions,
): Promise<NotificationLogDetail | null> {
  const row = await db.notificationLog.findFirst({
    where: { id, propertyId: { in: propertyIds } },
    select: {
      ...rowSelect,
      message: true,
      technicalError: true,
      attempts: {
        orderBy: [{ attemptNo: "desc" }],
        select: {
          id: true,
          attemptNo: true,
          channel: true,
          contact: true,
          status: true,
          providerMessageId: true,
          error: true,
          attemptedBy: { select: { name: true, email: true } },
          attemptedAt: true,
        },
      },
    },
  });
  if (!row) return null;
  const canSeeTech =
    options.canViewTechnicalError ||
    options.ownerPropertyIds.has(row.propertyId);
  return {
    ...toRow(row, options.contactsMasked),
    message: row.message,
    technicalError: canSeeTech ? row.technicalError : null,
    attempts: row.attempts.map((a) => ({
      id: a.id,
      attemptNo: a.attemptNo,
      channel: a.channel,
      contact: options.contactsMasked
        ? maskContact(a.channel, a.contact)
        : a.contact,
      status: a.status,
      providerMessageId: a.providerMessageId,
      error: canSeeTech ? a.error : null,
      attemptedByName: a.attemptedBy?.name ?? a.attemptedBy?.email ?? null,
      attemptedAt: a.attemptedAt.toISOString(),
    })),
  };
}

export async function findNotificationLog(
  db: PrismaClient,
  propertyIds: string[],
  id: string,
  options: NotificationViewOptions,
): Promise<NotificationLogDetail> {
  const detail = await findNotificationLogOrNull(db, propertyIds, id, options);
  if (!detail) throw new AppError("NOT_FOUND");
  return detail;
}
