import type { UserDelivery } from "@/shared/schemas/user-admin.schema";
import { mailSender } from "../../integrations/email/smtp";
import {
  accountMail,
  type AccountMailKind,
} from "../../integrations/email/templates/account-mail";
import { logger } from "../../lib/logger";

export type AccountLink = {
  kind: AccountMailKind;
  to: string;
  name: string;
  token: string;
  expires: Date;
  locale: string;
};

const pages: Record<AccountMailKind, string> = {
  invite: "invite",
  signup: "invite",
  email: "verify-email",
  reset: "reset-password",
  forgot: "reset-password",
};

// The token travels in the fragment, which browsers never send to servers or
// put in Referer headers.
export function accountLink({ kind, token, locale }: AccountLink) {
  const origin = new URL(process.env.AUTH_URL || "http://localhost:5173")
    .origin;
  const language = locale === "km" ? "km" : "en";
  return `${origin}/${language}/${pages[kind]}#token=${token}`;
}

/**
 * Emails the link. Without a mail server the link is returned once for the
 * administrator to pass on; it is never stored or logged.
 */
export async function deliverLink(link: AccountLink): Promise<UserDelivery> {
  const url = accountLink(link);
  const send = mailSender();
  if (!send) return { sent: "link", link: url };
  const name = link.name.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  try {
    await send({
      to: link.to,
      ...accountMail(link.kind, { name, link: url, expires: link.expires }),
    });
    return { sent: "email" };
  } catch (error) {
    logger.error("Account email failed", { kind: link.kind, error });
    return { sent: "failed" };
  }
}
