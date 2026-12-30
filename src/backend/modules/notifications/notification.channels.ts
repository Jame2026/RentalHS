import type { ChannelAvailability } from "@/shared/types/notification-log.types";

/**
 * Checks whether each outbound channel has its required server environment
 * variables configured. Never returns or logs secret values.
 */
export function getChannelAvailability(
  env: NodeJS.ProcessEnv = process.env,
): ChannelAvailability {
  return {
    email: Boolean(env.SMTP_HOST?.trim() && env.SMTP_FROM?.trim()),
    telegram: Boolean(env.TELEGRAM_BOT_TOKEN?.trim()),
    sms: Boolean(env.SMS_API_URL?.trim() && env.SMS_API_KEY?.trim()),
  };
}
