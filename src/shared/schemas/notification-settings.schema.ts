import { z } from "zod";
import type { NotificationType } from "./notification-log.schema";

export const NOTIFICATION_SETTINGS_KEY = "notifications.settings";

export const notificationSettingsSchema = z.object({
  enabled: z.object({
    invoice_issued: z.boolean(),
    payment_reminder: z.boolean(),
    overdue_notice: z.boolean(),
    payment_received: z.boolean(),
    contract_ending: z.boolean(),
  }),
  /** Days before invoice due date to send a payment reminder. */
  paymentReminderDaysBefore: z.coerce.number().int().min(1).max(60),
  /** Days after due date for the first overdue notice. */
  overdueFirstDaysAfter: z.coerce.number().int().min(1).max(30),
  /** Repeat interval (days) for subsequent overdue notices while unpaid. */
  overdueRepeatEveryDays: z.coerce.number().int().min(1).max(60),
  /** Days before contract end date to send ending notices. */
  contractEndingDaysBefore: z
    .array(z.coerce.number().int().min(1).max(180))
    .min(1)
    .max(5),
});

export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: {
    invoice_issued: true,
    payment_reminder: true,
    overdue_notice: true,
    payment_received: true,
    contract_ending: true,
  },
  paymentReminderDaysBefore: 7,
  overdueFirstDaysAfter: 1,
  overdueRepeatEveryDays: 7,
  contractEndingDaysBefore: [30, 10],
};

export function isNotificationTypeEnabled(
  settings: NotificationSettings,
  type: NotificationType,
): boolean {
  return settings.enabled[type];
}
