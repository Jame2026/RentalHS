import type { PrismaClient } from "@prisma/client";
import type {
  NotificationChannel,
  NotificationLogQuery,
} from "@/shared/schemas/notification-log.schema";
import { AppError } from "../../errors/app-error";
import { getChannelAvailability } from "./notification.channels";
import { computeInvoiceBalanceMinor } from "./notification.events";
import { buildNotificationWhere } from "./notification.repository";

export type SendAgainInput = {
  channel: NotificationChannel;
  confirmAlreadySent?: boolean;
};

export type SendAgainResult =
  | { ok: true; id: string; status: "waiting" }
  | {
      ok: false;
      reason:
        | "already_paid"
        | "already_waiting"
        | "confirm_required"
        | "channel_not_configured"
        | "no_contact"
        | "telegram_not_linked";
    };

function resolveContactForChannel(
  channel: NotificationChannel,
  tenant: {
    email: string | null;
    phone: string | null;
    telegramChatId: string | null;
  },
): { contact: string; missing: "no_contact" | "telegram_not_linked" | null } {
  if (channel === "telegram") {
    const c = tenant.telegramChatId?.trim() ?? "";
    return { contact: c, missing: c ? null : "telegram_not_linked" };
  }
  if (channel === "sms") {
    const c = tenant.phone?.trim() ?? "";
    return { contact: c, missing: c ? null : "no_contact" };
  }
  const c = tenant.email?.trim() ?? "";
  return { contact: c, missing: c ? null : "no_contact" };
}

/**
 * Queues a manual resend on the SAME notification_logs record, preserving all
 * earlier attempts. Never sends inside the HTTP request.
 */
export async function sendAgainNotification(
  db: PrismaClient,
  actorId: string,
  sendPropertyIds: string[],
  logId: string,
  input: SendAgainInput,
  now: Date = new Date(),
): Promise<SendAgainResult> {
  if (!sendPropertyIds.length) throw new AppError("FORBIDDEN");

  const log = await db.notificationLog.findFirst({
    where: { id: logId, propertyId: { in: sendPropertyIds } },
    select: {
      id: true,
      propertyId: true,
      type: true,
      status: true,
      channel: true,
      contact: true,
      relatedType: true,
      relatedId: true,
      tenant: {
        select: { email: true, phone: true, telegramChatId: true },
      },
    },
  });
  if (!log) throw new AppError("NOT_FOUND");

  // Prevent double-clicks / duplicate queued sends.
  if (log.status === "waiting") {
    return { ok: false, reason: "already_waiting" };
  }

  // Already sent messages require explicit confirmation first.
  if (log.status === "sent" && !input.confirmAlreadySent) {
    return { ok: false, reason: "confirm_required" };
  }

  // Check remaining invoice balance before resending reminder / overdue notices.
  if (
    (log.type === "payment_reminder" || log.type === "overdue_notice") &&
    log.relatedType === "invoice" &&
    log.relatedId
  ) {
    const balance = await computeInvoiceBalanceMinor(db, log.relatedId);
    if (!balance || balance.status === "paid" || balance.balanceMinor <= 0n) {
      return { ok: false, reason: "already_paid" };
    }
  }

  const availability = getChannelAvailability();
  if (!availability[input.channel]) {
    return { ok: false, reason: "channel_not_configured" };
  }

  const resolved = resolveContactForChannel(input.channel, log.tenant);
  if (resolved.missing) {
    return { ok: false, reason: resolved.missing };
  }

  // Optimistic claim so two simultaneous clicks cannot enqueue twice.
  const updated = await db.notificationLog.updateMany({
    where: {
      id: log.id,
      status: { in: ["sent", "failed"] },
    },
    data: {
      status: "waiting",
      channel: input.channel,
      contact: resolved.contact,
      failureCode: null,
      nextAttemptAt: now,
      lockedAt: null,
      lockedBy: null,
    },
  });
  if (updated.count !== 1) {
    return { ok: false, reason: "already_waiting" };
  }

  await db.auditLog.create({
    data: {
      userId: actorId,
      action: "notification.send_again",
      entity: "notification_log",
      entityId: log.id,
      metadata: {
        propertyId: log.propertyId,
        channel: input.channel,
        previousStatus: log.status,
      },
    },
  });

  return { ok: true, id: log.id, status: "waiting" };
}

export type RetryFailedResult = {
  queued: number;
  skippedPaid: number;
  skippedNoContact: number;
};

/**
 * Queues all failed notifications matching the current filters. Follows
 * property scoping, skips paid reminder/overdue invoices, and records the
 * manual action in Activity Logs.
 */
export async function retryFailedNotifications(
  db: PrismaClient,
  actorId: string,
  sendPropertyIds: string[],
  query: NotificationLogQuery,
  now: Date = new Date(),
): Promise<RetryFailedResult> {
  if (!sendPropertyIds.length) throw new AppError("FORBIDDEN");
  if (query.propertyId && !sendPropertyIds.includes(query.propertyId)) {
    throw new AppError("NOT_FOUND");
  }

  const where = {
    ...buildNotificationWhere(sendPropertyIds, query),
    status: "failed" as const,
  };

  const candidates = await db.notificationLog.findMany({
    where,
    take: 200,
    select: {
      id: true,
      propertyId: true,
      type: true,
      channel: true,
      contact: true,
      relatedType: true,
      relatedId: true,
    },
  });

  const result: RetryFailedResult = {
    queued: 0,
    skippedPaid: 0,
    skippedNoContact: 0,
  };
  const queuedIds: string[] = [];

  for (const item of candidates) {
    if (!item.contact.trim()) {
      result.skippedNoContact += 1;
      continue;
    }
    if (
      (item.type === "payment_reminder" || item.type === "overdue_notice") &&
      item.relatedType === "invoice" &&
      item.relatedId
    ) {
      const balance = await computeInvoiceBalanceMinor(db, item.relatedId);
      if (!balance || balance.status === "paid" || balance.balanceMinor <= 0n) {
        result.skippedPaid += 1;
        continue;
      }
    }
    const updated = await db.notificationLog.updateMany({
      where: { id: item.id, status: "failed" },
      data: {
        status: "waiting",
        failureCode: null,
        nextAttemptAt: now,
        lockedAt: null,
        lockedBy: null,
      },
    });
    if (updated.count === 1) {
      result.queued += 1;
      queuedIds.push(item.id);
    }
  }

  await db.auditLog.create({
    data: {
      userId: actorId,
      action: "notification.retry_failed",
      entity: "notification_log",
      entityId: queuedIds[0] ?? null,
      metadata: {
        queued: result.queued,
        skippedPaid: result.skippedPaid,
        skippedNoContact: result.skippedNoContact,
        filters: {
          q: query.q ?? null,
          type: query.type ?? null,
          channel: query.channel ?? null,
          from: query.from ?? null,
          to: query.to ?? null,
          propertyId: query.propertyId ?? null,
        },
      },
    },
  });

  return result;
}
