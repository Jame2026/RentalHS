import { z } from "zod";

export const notificationChannels = ["email", "telegram", "sms"] as const;
export type NotificationChannel = (typeof notificationChannels)[number];

export const notificationTypes = [
  "invoice_issued",
  "payment_reminder",
  "overdue_notice",
  "payment_received",
  "contract_ending",
] as const;
export type NotificationType = (typeof notificationTypes)[number];

export const notificationStatuses = ["waiting", "sent", "failed"] as const;
export type NotificationLogStatus = (typeof notificationStatuses)[number];

export const notificationRelatedTypes = [
  "invoice",
  "payment",
  "contract",
] as const;
export type NotificationRelatedType = (typeof notificationRelatedTypes)[number];

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date")
  .optional();

export const notificationLogQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  type: z.enum(notificationTypes).optional(),
  channel: z.enum(notificationChannels).optional(),
  status: z.enum(notificationStatuses).optional(),
  from: isoDate,
  to: isoDate,
  propertyId: z.string().trim().min(1).max(64).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  selected: z.string().trim().min(1).max(64).optional(),
});

export type NotificationLogQuery = z.infer<typeof notificationLogQuerySchema>;
