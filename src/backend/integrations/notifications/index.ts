import type { NotificationChannel } from "@/shared/schemas/notification-log.schema";
import type { ChannelAvailability } from "@/shared/types/notification-log.types";
import { createEmailSender } from "./email.sender";
import type { NotificationSender } from "./sender";
import { createSmsSender } from "./sms.sender";
import { createTelegramSender } from "./telegram.sender";

export type NotificationSenderRegistry = Record<
  NotificationChannel,
  NotificationSender
>;

export function createSenderRegistry(
  env: NodeJS.ProcessEnv = process.env,
): NotificationSenderRegistry {
  return {
    email: createEmailSender(env),
    telegram: createTelegramSender(env),
    sms: createSmsSender(env),
  };
}

export function senderAvailability(
  registry: NotificationSenderRegistry,
): ChannelAvailability {
  return {
    email: registry.email.isConfigured(),
    telegram: registry.telegram.isConfigured(),
    sms: registry.sms.isConfigured(),
  };
}

export type {
  NotificationSender,
  NotificationSendInput,
  NotificationSendResult,
} from "./sender";
