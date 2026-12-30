import type { PrismaClient } from "@prisma/client";
import type { NotificationType } from "@/shared/schemas/notification-log.schema";
import {
  createSenderRegistry,
  type NotificationSenderRegistry,
} from "../../integrations/notifications";
import { sanitizeErrorMessage } from "../../integrations/notifications/sender";

/** Automatic retries allowed after the first attempt fails temporarily. */
export const MAX_AUTO_RETRIES = 3;

/** Increasing backoff delays (ms) for retries 1, 2, and 3. */
export const RETRY_DELAYS_MS = [
  60_000, // 1 min
  5 * 60_000, // 5 min
  15 * 60_000, // 15 min
] as const;

const LOCK_TIMEOUT_MS = 5 * 60_000;
const DEFAULT_BATCH_SIZE = 20;
const WORKER_INTERVAL_MS = 30_000;

const SUBJECT_BY_TYPE: Record<NotificationType, { en: string; km: string }> = {
  invoice_issued: { en: "Invoice issued", km: "ចេញវិក្កយបត្រ" },
  payment_reminder: { en: "Payment reminder", km: "រំលឹកការបង់ប្រាក់" },
  overdue_notice: { en: "Overdue notice", km: "ជូនដំណឹងហួសកំណត់" },
  payment_received: { en: "Payment received", km: "បានទទួលប្រាក់" },
  contract_ending: { en: "Contract ending", km: "កិច្ចសន្យាជិតផុតកំណត់" },
};

export function subjectForNotification(
  type: NotificationType,
  language: string,
): string {
  const entry = SUBJECT_BY_TYPE[type];
  return language === "en" ? entry.en : entry.km;
}

export type QueueProcessResult = {
  processed: number;
  sent: number;
  failed: number;
  retrying: number;
};

/**
 * Claims and processes due "waiting" notification logs. Never sends inside a
 * user-facing HTTP request.
 */
export async function processPendingNotifications(
  db: PrismaClient,
  registry: NotificationSenderRegistry,
  options: {
    now?: Date;
    batchSize?: number;
    workerId?: string;
  } = {},
): Promise<QueueProcessResult> {
  const now = options.now ?? new Date();
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const workerId = options.workerId ?? `worker-${process.pid}`;
  const staleLockBefore = new Date(now.getTime() - LOCK_TIMEOUT_MS);

  const candidates = await db.notificationLog.findMany({
    where: {
      status: "waiting",
      AND: [
        { OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
        { OR: [{ lockedAt: null }, { lockedAt: { lt: staleLockBefore } }] },
      ],
    },
    orderBy: [{ createdAt: "asc" }],
    take: batchSize,
    select: { id: true },
  });

  const result: QueueProcessResult = {
    processed: 0,
    sent: 0,
    failed: 0,
    retrying: 0,
  };

  for (const candidate of candidates) {
    const claimed = await db.notificationLog.updateMany({
      where: {
        id: candidate.id,
        status: "waiting",
        OR: [{ lockedAt: null }, { lockedAt: { lt: staleLockBefore } }],
      },
      data: {
        lockedAt: now,
        lockedBy: workerId,
      },
    });
    if (claimed.count !== 1) continue;

    const outcome = await deliverSingleLog(db, registry, candidate.id, now);
    result.processed += 1;
    if (outcome === "sent") result.sent += 1;
    else if (outcome === "failed") result.failed += 1;
    else if (outcome === "retrying") result.retrying += 1;
  }

  return result;
}

async function deliverSingleLog(
  db: PrismaClient,
  registry: NotificationSenderRegistry,
  logId: string,
  now: Date,
): Promise<"sent" | "failed" | "retrying"> {
  const log = await db.notificationLog.findUnique({
    where: { id: logId },
    select: {
      id: true,
      type: true,
      channel: true,
      contact: true,
      language: true,
      message: true,
      attemptCount: true,
    },
  });
  if (!log) return "failed";

  // Count how many automatic attempts have already failed on the current send cycle.
  const latestAttempt = await db.notificationAttempt.findFirst({
    where: { logId: log.id },
    orderBy: [{ attemptNo: "desc" }],
    select: { attemptNo: true, attemptedById: true },
  });
  const nextAttemptNo = (latestAttempt?.attemptNo ?? 0) + 1;

  // Determine the number of prior automatic attempts since the last manual resend.
  const priorAttempts = await db.notificationAttempt.findMany({
    where: { logId: log.id },
    orderBy: [{ attemptNo: "desc" }],
    take: MAX_AUTO_RETRIES + 2,
    select: { status: true, attemptedById: true },
  });
  let autoFailuresInCycle = 0;
  for (const prev of priorAttempts) {
    if (prev.status === "sent") break;
    if (prev.status === "failed") autoFailuresInCycle += 1;
    // A manual attempt starts a fresh cycle.
    if (prev.attemptedById !== null) break;
  }

  const attempt = await db.notificationAttempt.create({
    data: {
      logId: log.id,
      attemptNo: nextAttemptNo,
      channel: log.channel,
      contact: log.contact,
      status: "waiting",
      attemptedAt: now,
    },
    select: { id: true },
  });

  const sender = registry[log.channel];
  let sendResult;
  if (!sender.isConfigured()) {
    sendResult = {
      ok: false as const,
      retryable: false,
      failureCode: "channel_not_configured" as const,
      technicalError: `Channel ${log.channel} is not configured in server environment`,
    };
  } else if (!log.contact.trim()) {
    sendResult = {
      ok: false as const,
      retryable: false,
      failureCode:
        log.channel === "telegram"
          ? ("telegram_not_linked" as const)
          : ("no_contact" as const),
      technicalError: `Tenant has no contact saved for channel ${log.channel}`,
    };
  } else {
    try {
      sendResult = await sender.send({
        to: log.contact,
        subject: subjectForNotification(log.type, log.language),
        text: log.message,
      });
    } catch (error) {
      sendResult = {
        ok: false as const,
        retryable: true,
        failureCode: "temporary_error" as const,
        technicalError: sanitizeErrorMessage(error),
      };
    }
  }

  if (sendResult.ok) {
    await db.notificationAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "sent",
        providerMessageId: sendResult.providerMessageId,
      },
    });
    await db.notificationLog.update({
      where: { id: log.id },
      data: {
        status: "sent",
        sentAt: now,
        failureCode: null,
        technicalError: null,
        attemptCount: { increment: 1 },
        nextAttemptAt: null,
        lockedAt: null,
        lockedBy: null,
      },
    });
    return "sent";
  }

  await db.notificationAttempt.update({
    where: { id: attempt.id },
    data: {
      status: "failed",
      error: sendResult.technicalError,
    },
  });

  // Temporary error: retry automatically up to MAX_AUTO_RETRIES times with increasing delays.
  // Permanent error: mark failed immediately with zero automatic retries.
  if (sendResult.retryable && autoFailuresInCycle < MAX_AUTO_RETRIES) {
    const delayMs =
      RETRY_DELAYS_MS[autoFailuresInCycle] ??
      RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1];
    await db.notificationLog.update({
      where: { id: log.id },
      data: {
        status: "waiting",
        failureCode: sendResult.failureCode,
        technicalError: sendResult.technicalError,
        attemptCount: { increment: 1 },
        nextAttemptAt: new Date(now.getTime() + delayMs),
        lockedAt: null,
        lockedBy: null,
      },
    });
    return "retrying";
  }

  await db.notificationLog.update({
    where: { id: log.id },
    data: {
      status: "failed",
      failureCode: sendResult.retryable
        ? "temporary_error"
        : sendResult.failureCode,
      technicalError: sendResult.technicalError,
      attemptCount: { increment: 1 },
      nextAttemptAt: null,
      lockedAt: null,
      lockedBy: null,
    },
  });
  return "failed";
}

/**
 * Starts the background notification delivery loop inside the Express API
 * server. Disable with NOTIFICATIONS_WORKER_ENABLED=false.
 */
export function startNotificationWorker(db: PrismaClient): () => void {
  if (process.env.NOTIFICATIONS_WORKER_ENABLED === "false") {
    return () => {};
  }
  const registry = createSenderRegistry();
  let running = false;

  const tick = () => {
    if (running) return;
    running = true;
    processPendingNotifications(db, registry)
      .catch((error) => {
        console.error(
          "[notifications] queue tick error:",
          sanitizeErrorMessage(error),
        );
      })
      .finally(() => {
        running = false;
      });
  };

  const timer = setInterval(tick, WORKER_INTERVAL_MS);
  timer.unref?.();
  return () => clearInterval(timer);
}
