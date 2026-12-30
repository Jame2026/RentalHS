import type {
  NotificationChannel,
  NotificationLogStatus,
  NotificationRelatedType,
  NotificationType,
} from "../schemas/notification-log.schema";

export type NotificationLogStats = {
  total: number;
  sent: number;
  failed: number;
  waiting: number;
};

export type NotificationLogAttempt = {
  id: string;
  attemptNo: number;
  channel: NotificationChannel;
  contact: string;
  status: NotificationLogStatus;
  providerMessageId: string | null;
  // Visible to owners/administrators only.
  error: string | null;
  attemptedByName: string | null;
  attemptedAt: string;
};

export type NotificationLogRow = {
  id: string;
  propertyId: string;
  propertyName: string;
  tenantId: string;
  tenantName: string;
  tenantNameKm: string | null;
  roomId: string | null;
  roomUnit: string | null;
  contractId: string | null;
  type: NotificationType;
  channel: NotificationChannel;
  contact: string;
  language: string;
  status: NotificationLogStatus;
  failureCode: string | null;
  relatedType: NotificationRelatedType | null;
  relatedId: string | null;
  attemptCount: number;
  scheduledAt: string | null;
  sentAt: string | null;
  createdAt: string;
};

export type NotificationLogDetail = NotificationLogRow & {
  message: string;
  // Full provider error saved for owners/administrators only.
  technicalError: string | null;
  attempts: NotificationLogAttempt[];
};

export type ChannelAvailability = {
  email: boolean;
  telegram: boolean;
  sms: boolean;
};

export type NotificationLogList = {
  rows: NotificationLogRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  stats: NotificationLogStats;
  // Count of failed logs matching the current filters.
  failedCount: number;
  channels: ChannelAvailability;
  permissions: {
    canSend: boolean;
    canViewTechnicalError: boolean;
    contactsMasked: boolean;
  };
  selected: NotificationLogDetail | null;
};
