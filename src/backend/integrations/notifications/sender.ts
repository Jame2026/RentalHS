import type { NotificationChannel } from "@/shared/schemas/notification-log.schema";

export type NotificationSendInput = {
  to: string;
  subject: string;
  text: string;
};

export type NotificationSendResult =
  | {
      ok: true;
      providerMessageId: string | null;
    }
  | {
      ok: false;
      /** Temporary errors retry up to 3 times; permanent errors stop immediately. */
      retryable: boolean;
      failureCode:
        | "no_contact"
        | "invalid_contact"
        | "channel_not_configured"
        | "telegram_not_linked"
        | "provider_rejected"
        | "temporary_error"
        | "unknown";
      /** Safe-to-store provider error detail (shown to owners/administrators only). */
      technicalError: string;
    };

export interface NotificationSender {
  readonly channel: NotificationChannel;
  isConfigured(): boolean;
  send(input: NotificationSendInput): Promise<NotificationSendResult>;
}

/**
 * Strips potential bearer tokens / bot tokens / passwords from error strings
 * before storing them for administrator diagnostics.
 */
export function sanitizeErrorMessage(raw: unknown): string {
  const text =
    raw instanceof Error
      ? `${raw.name}: ${raw.message}`
      : typeof raw === "string"
        ? raw
        : "Unexpected delivery error";
  return text
    .replace(/bot\d+:[A-Za-z0-9_-]+/gi, "bot[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .slice(0, 500);
}
