import type { PrismaClient } from "@prisma/client";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { sanitizeErrorMessage } from "../../integrations/notifications/sender";
import {
  logNotificationSummary,
  notificationRow,
  loadNotificationSettings,
  minorOfDecimal,
} from "./notification.events";

const PHNOM_PENH_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

/** Current YYYY-MM-DD date in Asia/Phnom_Penh. */
export function phnomPenhToday(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + PHNOM_PENH_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dayDiff(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split("-").map(Number);
  const [ty, tm, td] = toDate.split("-").map(Number);
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS,
  );
}

function dateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export type DailyJobResult = {
  date: string;
  remindersCreated: number;
  overdueCreated: number;
  contractEndingCreated: number;
};

/**
 * Runs the daily notification sweep (payment reminders, overdue notices, and
 * contract ending notices). Idempotent via unique event_key so running it
 * twice on the same day never creates duplicate logs.
 */
export async function runDailyNotifications(
  db: PrismaClient,
  now: Date = new Date(),
): Promise<DailyJobResult> {
  const today = phnomPenhToday(now);
  const settings = await loadNotificationSettings(db);
  const pending: ReturnType<typeof notificationRow>[] = [];
  const result: DailyJobResult = {
    date: today,
    remindersCreated: 0,
    overdueCreated: 0,
    contractEndingCreated: 0,
  };

  if (settings.enabled.payment_reminder || settings.enabled.overdue_notice) {
    const invoices = await db.invoice.findMany({
      where: { status: "issued" },
      select: {
        id: true,
        number: true,
        currency: true,
        totalMinor: true,
        dueDate: true,
        contractId: true,
        allocations: {
          where: { payment: { status: "paid" } },
          select: { amount: true },
        },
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

    for (const inv of invoices) {
      const paidMinor = inv.allocations.reduce(
        (sum, a) => sum + minorOfDecimal(a.amount, inv.currency),
        0n,
      );
      const balanceMinor = inv.totalMinor - paidMinor;
      // Paid invoices never get reminders or overdue notices.
      if (balanceMinor <= 0n) continue;

      const tenant = inv.contract.tenants[0]?.tenant;
      const propertyId = inv.contract.room.propertyId;
      if (!tenant || !propertyId) continue;

      const dueDate = dateOnly(inv.dueDate);
      const daysUntilDue = dayDiff(today, dueDate);

      if (
        settings.enabled.payment_reminder &&
        daysUntilDue === settings.paymentReminderDaysBefore
      ) {
        pending.push(
          notificationRow({
            propertyId,
            tenant,
            roomId: inv.contract.roomId,
            roomUnit: inv.contract.room.unit,
            contractId: inv.contractId,
            type: "payment_reminder",
            relatedType: "invoice",
            relatedId: inv.id,
            eventKey: `due:${inv.id}:${today}`,
            scheduledAt: now,
            now,
            templateData: {
              invoiceNumber: inv.number,
              amount: formatLedgerMoney(balanceMinor.toString(), inv.currency),
              dueDate,
            },
          }),
        );
      }

      if (settings.enabled.overdue_notice && daysUntilDue < 0) {
        const daysOverdue = Math.abs(daysUntilDue);
        const matchesFirst = daysOverdue === settings.overdueFirstDaysAfter;
        const matchesRepeat =
          daysOverdue > settings.overdueFirstDaysAfter &&
          (daysOverdue - settings.overdueFirstDaysAfter) %
            settings.overdueRepeatEveryDays ===
            0;
        if (matchesFirst || matchesRepeat) {
          pending.push(
            notificationRow({
              propertyId,
              tenant,
              roomId: inv.contract.roomId,
              roomUnit: inv.contract.room.unit,
              contractId: inv.contractId,
              type: "overdue_notice",
              relatedType: "invoice",
              relatedId: inv.id,
              eventKey: `overdue:${inv.id}:${today}`,
              scheduledAt: now,
              now,
              templateData: {
                invoiceNumber: inv.number,
                amount: formatLedgerMoney(
                  balanceMinor.toString(),
                  inv.currency,
                ),
                dueDate,
              },
            }),
          );
        }
      }
    }
  }

  if (settings.enabled.contract_ending) {
    const contracts = await db.contract.findMany({
      where: { status: "active", endDate: { not: null } },
      select: {
        id: true,
        endDate: true,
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
    });

    for (const contract of contracts) {
      if (!contract.endDate) continue;
      const tenant = contract.tenants[0]?.tenant;
      const propertyId = contract.room.propertyId;
      if (!tenant || !propertyId) continue;

      const endDate = dateOnly(contract.endDate);
      const daysLeft = dayDiff(today, endDate);
      if (!settings.contractEndingDaysBefore.includes(daysLeft)) continue;

      pending.push(
        notificationRow({
          propertyId,
          tenant,
          roomId: contract.roomId,
          roomUnit: contract.room.unit,
          contractId: contract.id,
          type: "contract_ending",
          relatedType: "contract",
          relatedId: contract.id,
          eventKey: `contract_ending:${contract.id}:${daysLeft}d:${today}`,
          scheduledAt: now,
          now,
          templateData: { endDate },
        }),
      );
    }
  }

  if (!pending.length) return result;
  // ON CONFLICT keeps repeated event keys from aborting the audit transaction.
  const created = await db.$transaction(async (tx) => {
    const rows = await tx.notificationLog.createManyAndReturn({
      data: pending,
      skipDuplicates: true,
      select: { id: true, propertyId: true, type: true },
    });
    await logNotificationSummary(tx, null, "notification.schedule", rows);
    return rows;
  });
  for (const row of created) {
    if (row.type === "payment_reminder") result.remindersCreated++;
    if (row.type === "overdue_notice") result.overdueCreated++;
    if (row.type === "contract_ending") result.contractEndingCreated++;
  }
  return result;
}

/**
 * Schedules the daily notification job to run at 08:00 Asia/Phnom_Penh.
 * Disable with NOTIFICATIONS_SCHEDULER_ENABLED=false.
 */
export function startDailyNotificationScheduler(db: PrismaClient): () => void {
  if (process.env.NOTIFICATIONS_SCHEDULER_ENABLED === "false") {
    return () => {};
  }

  let lastRunDate: string | null = null;
  let running = false;

  const check = () => {
    const now = new Date();
    const shifted = new Date(now.getTime() + PHNOM_PENH_OFFSET_MS);
    const hour = shifted.getUTCHours();
    const today = phnomPenhToday(now);
    // Run once per day starting at 08:00 Asia/Phnom_Penh.
    if (hour !== 8 || lastRunDate === today || running) return;
    running = true;
    lastRunDate = today;
    runDailyNotifications(db, now)
      .catch((error) => {
        console.error(
          "[notifications] daily job failed:",
          sanitizeErrorMessage(error),
        );
      })
      .finally(() => {
        running = false;
      });
  };

  const timer = setInterval(check, 60_000);
  timer.unref?.();
  return () => clearInterval(timer);
}
