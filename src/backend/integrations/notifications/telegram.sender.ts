import {
  sanitizeErrorMessage,
  type NotificationSender,
  type NotificationSendInput,
  type NotificationSendResult,
} from "./sender";

const CHAT_ID_PATTERN = /^-?\d{4,20}$/;

export function createTelegramSender(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): NotificationSender {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();

  return {
    channel: "telegram",
    isConfigured() {
      return Boolean(token);
    },
    async send(input: NotificationSendInput): Promise<NotificationSendResult> {
      if (!token) {
        return {
          ok: false,
          retryable: false,
          failureCode: "channel_not_configured",
          technicalError: "TELEGRAM_BOT_TOKEN is not configured",
        };
      }
      const chatId = input.to.trim();
      if (!chatId) {
        return {
          ok: false,
          retryable: false,
          failureCode: "telegram_not_linked",
          technicalError: "Tenant has no linked Telegram chat_id",
        };
      }
      if (!CHAT_ID_PATTERN.test(chatId)) {
        return {
          ok: false,
          retryable: false,
          failureCode: "invalid_contact",
          technicalError: "Telegram chat_id must be numeric",
        };
      }

      try {
        const response = await fetchImpl(
          `https://api.telegram.org/bot${token}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(10_000),
            body: JSON.stringify({
              chat_id: chatId,
              text: input.text,
            }),
          },
        );
        const body = (await response.json().catch(() => null)) as {
          ok?: boolean;
          description?: string;
          error_code?: number;
          result?: { message_id?: number };
        } | null;

        if (response.ok && body?.ok) {
          return {
            ok: true,
            providerMessageId:
              body.result?.message_id != null
                ? String(body.result.message_id)
                : null,
          };
        }

        const status = body?.error_code ?? response.status;
        const retryable = status === 429 || status >= 500;
        return {
          ok: false,
          retryable,
          failureCode: retryable ? "temporary_error" : "provider_rejected",
          technicalError: sanitizeErrorMessage(
            `Telegram ${status}: ${body?.description ?? response.statusText}`,
          ),
        };
      } catch (error) {
        return {
          ok: false,
          retryable: true,
          failureCode: "temporary_error",
          technicalError: sanitizeErrorMessage(error),
        };
      }
    },
  };
}
