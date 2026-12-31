import { logActivity } from "../audit-logs/activity.service.ts";
import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  NotificationChannel,
  NotificationRelatedType,
  NotificationType,
} from "../../../shared/schemas/notification-log.schema.ts";
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  isNotificationTypeEnabled,
  NOTIFICATION_SETTINGS_KEY,
  notificationSettingsSchema,
  type NotificationSettings,
} from "../../../shared/schemas/notification-settings.schema.ts";
import { formatLedgerMoney } from "../../../shared/utils/ledger-text.ts";
import { sanitizeErrorMessage } from "../../integrations/notifications/sender.ts";
import {
  renderNotificationMessage,
  resolveNotificationLanguage,
  type NotificationTemplateData,
} from "./notification.templates.ts";

const MINOR_DIVISOR = { USD: 100n, KHR: 1n } as const;

export function minorOfDecimal(
  amount: Prisma.Decimal | string | number,
  currency: "USD" | "KHR",
): bigint {
  const str = String(amount).trim();
  const [wholePart = "0", fracPart = ""] = str.split(".");
  const divisor = MINOR_DIVISOR[currency];
  if (divisor === 1n) {
    return BigInt(wholePart || "0");
  }
  const padded = (fracPart + "00").slice(0, 2);
  const sign = wholePart.startsWith("-") ? -1n : 1n;
  const absWhole = BigInt(wholePart.replace("-", "") || "0");
  return sign * (absWhole * 100n + BigInt(padded));
}

export async function loadNotificationSettings(
  db: Pick<PrismaClient, "setting">,
): Promise<NotificationSettings> {
  const row = await db.setting.findUnique({
    where: { key: NOTIFICATION_SETTINGS_KEY },
    select: { value: true },
  });
  if (!row) return DEFAULT_NOTIFICATION_SETTINGS;
  const parsed = notificationSettingsSchema.safeParse(row.value);
  return parsed.success ? parsed.data : DEFAULT_NOTIFICATION_SETTINGS;
}

export async function saveNotificationSettings(
  db: PrismaClient,
  actorId: string,
  input: NotificationSettings,
): Promise<NotificationSettings> {
  const value = notificationSettingsSchema.parse(input);
  return db.$transaction(async (tx) => {
    const key = NOTIFICATION_SETTINGS_KEY;
    // Serialize even the first save, when the defaults exist only in memory.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    const before = await loadNotificationSettings(tx);
    await tx.setting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
    await logActivity(tx, {
      actorId,
      action: "settings.notifications.update",
      organizationId: null,
      propertyId: null,
      recordId: key,
      before,
      after: value,
    });
    return value;
  });
}

/**
 * Resolves the tenant's preferred channel and contact WITHOUT silently falling
 * back to another channel.
 */
export function resolveTenantChannelContact(tenant: {
  preferredChannel: NotificationChannel | null;
  email: string | null;
  phone: string | null;
  telegramChatId: string | null;
}): {
  channel: NotificationChannel;
  contact: string;
  missingReason: "no_contact" | "telegram_not_linked" | null;
} {
  const channel: NotificationChannel = tenant.preferredChannel ?? "email";
  if (channel === "telegram") {
    const chatId = tenant.telegramChatId?.trim() ?? "";
    return {
      channel,
      contact: chatId,
      missingReason: chatId ? null : "telegram_not_linked",
    };
  }
  if (channel === "sms") {
    const phone = tenant.phone?.trim() ?? "";
    return {
      channel,
      contact: phone,
      missingReason: phone ? null : "no_contact",
    };
  }
  const email = tenant.email?.trim() ?? "";
  return {
    channel,
    contact: email,
    missingReason: email ? null : "no_contact",
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

type NotificationInput = {
  propertyId: string;
  tenant: {
    id: string;
    name: string;
    nameKm?: string | null;
    language?: string | null;
    preferredChannel: NotificationChannel | null;
    email: string | null;
    phone: string | null;
    telegramChatId: string | null;
  };
  roomId?: string | null;
  roomUnit?: string | null;
  contractId?: string | null;
  type: NotificationType;
  relatedType?: NotificationRelatedType | null;
  relatedId?: string | null;
  eventKey: string;
  templateData: Omit<NotificationTemplateData, "tenantName" | "roomUnit">;
  scheduledAt?: Date | null;
  now?: Date;
};

export function notificationRow(
  params: NotificationInput,
): Prisma.NotificationLogCreateManyInput {
  const now = params.now ?? new Date();
  const language = resolveNotificationLanguage(params.tenant.language);
  const tenantDisplayName =
    language === "km" && params.tenant.nameKm?.trim()
      ? params.tenant.nameKm.trim()
      : params.tenant.name;
  const { channel, contact, missingReason } = resolveTenantChannelContact(
    params.tenant,
  );

  const message = renderNotificationMessage(params.type, language, {
    ...params.templateData,
    tenantName: tenantDisplayName,
    roomUnit: params.roomUnit,
  });

  return {
    propertyId: params.propertyId,
    tenantId: params.tenant.id,
    roomId: params.roomId ?? null,
    contractId: params.contractId ?? null,
    type: params.type,
    channel,
    contact,
    language,
    message,
    status: missingReason ? "failed" : "waiting",
    failureCode: missingReason,
    technicalError: missingReason
      ? `Tenant has no contact saved for preferred channel "${channel}"`
      : null,
    relatedType: params.relatedType ?? null,
    relatedId: params.relatedId ?? null,
    eventKey: params.eventKey,
    scheduledAt: params.scheduledAt ?? null,
    nextAttemptAt: missingReason ? null : now,
  };
}

export async function logNotificationSummary(
  tx: Prisma.TransactionClient,
  actorId: string | null,
  action:
    | "notification.send_again"
    | "notification.retry_failed"
    | "notification.schedule",
  rows: { id: string; propertyId: string }[],
) {
  // Only summarize rows actually claimed or inserted, never the requested filters.
  for (const [propertyId, group] of Map.groupBy(
    rows,
    (row) => row.propertyId,
  )) {
    await logActivity(tx, {
      actorId,
      action,
      propertyId,
      recordId: group[0].id,
      messageValues: { count: group.length },
    });
  }
}

/**
 * Creates a single idempotent notification log row using eventKey.
 * If the tenant has no contact for their preferred channel, saves as Failed
 * with a clear reason (never silently switching channels).
 */
export async function enqueueNotification(
  db: PrismaClient,
  params: NotificationInput,
): Promise<{
  created: boolean;
  id: string | null;
  status: "waiting" | "failed" | "skipped";
}> {
  const settings = await loadNotificationSettings(db);
  if (!isNotificationTypeEnabled(settings, params.type)) {
    return { created: false, id: null, status: "skipped" };
  }

  try {
    const created = await db.notificationLog.create({
      data: notificationRow(params),
      select: { id: true, status: true },
    });
    return {
      created: true,
      id: created.id,
      status: created.status === "failed" ? "failed" : "waiting",
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { created: false, id: null, status: "skipped" };
    }
    throw error;
  }
}

/**
 * Computes remaining unpaid balance in minor units for an invoice.
 */
export async function computeInvoiceBalanceMinor(
  db: PrismaClient,
  invoiceId: string,
): Promise<{ status: string; balanceMinor: bigint } | null> {
  const invoice = await db.invoice.findUnique({
    where: { id: invoiceId },
    select: {
      status: true,
      totalMinor: true,
      currency: true,
      allocations: {
        where: { payment: { status: "paid" } },
        select: { amount: true },
      },
    },
  });
  if (!invoice) return null;
  const paidMinor = invoice.allocations.reduce(
    (sum, a) => sum + minorOfDecimal(a.amount, invoice.currency),
    0n,
  );
  const balanceMinor = invoice.totalMinor - paidMinor;
  return {
    status: invoice.status,
    balanceMinor: balanceMinor > 0n ? balanceMinor : 0n,
  };
}

/**
 * Post-commit hook: queues "Invoice issued". Errors are logged and swallowed so
 * a notification failure never cancels or undoes an invoice.
 */
export async function queueInvoiceIssuedNotification(
  db: PrismaClient,
  invoiceId: string,
): Promise<void> {
  try {
    const invoice = await db.invoice.findUnique({
      where: { id: invoiceId },
      select: {
        id: true,
        number: true,
        currency: true,
        totalMinor: true,
        dueDate: true,
        contractId: true,
        contract: {
          select: {
            roomId: true,
            room: { select: { unit: true, propertyId: true } },
            tenants: {
              orderBy: [
                { isPrimary: "desc" },
                { createdAt: "asc" },
                { tenantId: "asc" },
              ],
              take: 1,
              select: {
                tenant: {
                  select: {
                    id: true,
                    name: true,
                    nameKm: true,
                    language: true,
                    preferredChannel: true,
                    email: true,
                    phone: true,
                    telegramChatId: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    const tenant = invoice?.contract.tenants[0]?.tenant;
    const propertyId = invoice?.contract.room.propertyId;
    if (!invoice || !tenant || !propertyId) return;

    await enqueueNotification(db, {
      propertyId,
      tenant,
      roomId: invoice.contract.roomId,
      roomUnit: invoice.contract.room.unit,
      contractId: invoice.contractId,
      type: "invoice_issued",
      relatedType: "invoice",
      relatedId: invoice.id,
      eventKey: `invoice_issued:${invoice.id}`,
      templateData: {
        invoiceNumber: invoice.number,
        amount: formatLedgerMoney(
          invoice.totalMinor.toString(),
          invoice.currency,
        ),
        dueDate: invoice.dueDate.toISOString().slice(0, 10),
      },
    });
  } catch (error) {
    console.error(
      "[notifications] failed to queue invoice_issued:",
      sanitizeErrorMessage(error),
    );
  }
}

/**
 * Post-commit hook: queues "Payment received". Errors are logged and swallowed
 * so a notification failure never cancels or undoes a confirmed payment.
 */
export async function queuePaymentReceivedNotification(
  db: PrismaClient,
  paymentId: string,
): Promise<void> {
  try {
    const payment = await db.payment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        receipt: { select: { number: true } },
        tenant: {
          select: {
            id: true,
            name: true,
            nameKm: true,
            propertyId: true,
            language: true,
            preferredChannel: true,
            email: true,
            phone: true,
            telegramChatId: true,
          },
        },
        contract: {
          select: {
            room: { select: { propertyId: true } },
          },
        },
        allocations: {
          where: { invoiceId: { not: null } },
          take: 1,
          select: {
            invoice: {
              select: {
                contractId: true,
                contract: {
                  select: {
                    roomId: true,
                    room: { select: { unit: true, propertyId: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!payment || payment.status !== "paid") return;
    const alloc = payment.allocations[0]?.invoice;
    const propertyId =
      alloc?.contract.room.propertyId ??
      payment.contract?.room.propertyId ??
      payment.tenant.propertyId;
    if (!propertyId) return;

    const minor = minorOfDecimal(payment.amount, payment.currency);
    await enqueueNotification(db, {
      propertyId,
      tenant: payment.tenant,
      roomId: alloc?.contract.roomId ?? null,
      roomUnit: alloc?.contract.room.unit ?? null,
      contractId: alloc?.contractId ?? null,
      type: "payment_received",
      relatedType: "payment",
      relatedId: payment.id,
      eventKey: `payment_received:${payment.id}`,
      templateData: {
        amount: formatLedgerMoney(minor.toString(), payment.currency),
        receiptNumber: payment.receipt?.number ?? null,
      },
    });
  } catch (error) {
    console.error(
      "[notifications] failed to queue payment_received:",
      sanitizeErrorMessage(error),
    );
  }
}
