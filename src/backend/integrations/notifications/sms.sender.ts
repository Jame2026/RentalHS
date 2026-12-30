import {
  sanitizeErrorMessage,
  type NotificationSender,
  type NotificationSendInput,
  type NotificationSendResult,
} from "./sender";

const PHONE_PATTERN = /^\+?[\d\s\-()]{7,20}$/;

export function createSmsSender(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): NotificationSender {
  const apiUrl = env.SMS_API_URL?.trim();
  const apiKey = env.SMS_API_KEY?.trim();
  const senderId = env.SMS_FROM?.trim();

  return {
    channel: "sms",
    isConfigured() {
      return Boolean(apiUrl && apiKey);
    },
    async send(input: NotificationSendInput): Promise<NotificationSendResult> {
      if (!apiUrl || !apiKey) {
        return {
          ok: false,
          retryable: false,
          failureCode: "channel_not_configured",
          technicalError: "SMS_API_URL or SMS_API_KEY is not configured",
        };
      }
      const phone = input.to.trim();
      if (!phone) {
        return {
          ok: false,
          retryable: false,
          failureCode: "no_contact",
          technicalError: "Recipient phone number is empty",
        };
      }
      if (!PHONE_PATTERN.test(phone)) {
        return {
          ok: false,
          retryable: false,
          failureCode: "invalid_contact",
          technicalError: "Recipient phone number format is invalid",
        };
      }

      try {
        const response = await fetchImpl(apiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(10_000),
          body: JSON.stringify({
            to: phone.replace(/[\s\-()]/g, ""),
            from: senderId || undefined,
            text: input.text,
          }),
        });
        const body = (await response.json().catch(() => null)) as {
          id?: string;
          messageId?: string;
          error?: string;
        } | null;

        if (response.ok) {
          return {
            ok: true,
            providerMessageId: body?.messageId ?? body?.id ?? null,
          };
        }

        const retryable = response.status === 429 || response.status >= 500;
        return {
          ok: false,
          retryable,
          failureCode: retryable ? "temporary_error" : "provider_rejected",
          technicalError: sanitizeErrorMessage(
            `SMS ${response.status}: ${body?.error ?? response.statusText}`,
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
