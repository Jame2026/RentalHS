import nodemailer from "nodemailer";
import {
  sanitizeErrorMessage,
  type NotificationSender,
  type NotificationSendInput,
  type NotificationSendResult,
} from "./sender";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PERMANENT_SMTP_CODES = new Set(["EENVELOPE", "EADDRESS", "EMESSAGE"]);

export function createEmailSender(
  env: NodeJS.ProcessEnv = process.env,
): NotificationSender {
  const host = env.SMTP_HOST?.trim();
  const from = env.SMTP_FROM?.trim();
  const port = Number(env.SMTP_PORT || 587);
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASSWORD;
  const local = host === "127.0.0.1" || host === "localhost";

  return {
    channel: "email",
    isConfigured() {
      return Boolean(host && from);
    },
    async send(input: NotificationSendInput): Promise<NotificationSendResult> {
      if (!host || !from) {
        return {
          ok: false,
          retryable: false,
          failureCode: "channel_not_configured",
          technicalError: "SMTP_HOST or SMTP_FROM is not configured",
        };
      }
      const recipient = input.to.trim();
      if (!recipient) {
        return {
          ok: false,
          retryable: false,
          failureCode: "no_contact",
          technicalError: "Recipient email is empty",
        };
      }
      if (!EMAIL_PATTERN.test(recipient)) {
        return {
          ok: false,
          retryable: false,
          failureCode: "invalid_contact",
          technicalError: "Recipient email address format is invalid",
        };
      }

      try {
        const transport = nodemailer.createTransport({
          host,
          port,
          secure: port === 465,
          requireTLS: port !== 465 && !local,
          auth: user ? { user, pass } : undefined,
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 20_000,
        });
        const info = await transport.sendMail({
          from,
          to: recipient,
          subject: input.subject,
          text: input.text,
        });
        return {
          ok: true,
          providerMessageId: info.messageId || null,
        };
      } catch (error) {
        const err = error as {
          code?: unknown;
          responseCode?: unknown;
          message?: unknown;
        };
        const code = typeof err.code === "string" ? err.code : "";
        const responseCode =
          typeof err.responseCode === "number" ? err.responseCode : 0;

        // 5xx SMTP responses or invalid recipient codes are permanent.
        const permanent =
          PERMANENT_SMTP_CODES.has(code) ||
          (responseCode >= 500 && responseCode < 600);

        return {
          ok: false,
          retryable: !permanent,
          failureCode: permanent ? "invalid_contact" : "temporary_error",
          technicalError: sanitizeErrorMessage(
            code ? `${code} (${responseCode || "no-status"}): ${String(err.message ?? "")}` : error,
          ),
        };
      }
    },
  };
}
