import type { NotificationChannel } from "../schemas/notification-log.schema";

/**
 * Partially masks a recipient contact for Staff viewers.
 * Examples:
 *  - sms:      "012 000 102" -> "012 *** 102"
 *  - email:    "sok.dara@example.com" -> "s***@example.com"
 *  - telegram: "123456789" -> "***6789"
 */
export function maskContact(
  channel: NotificationChannel,
  contact: string,
): string {
  const value = contact.trim();
  if (!value) return "";

  if (channel === "email") {
    const at = value.indexOf("@");
    if (at <= 0) return "***";
    const local = value.slice(0, at);
    const domain = value.slice(at + 1);
    return `${local.charAt(0)}***@${domain}`;
  }

  if (channel === "sms") {
    const digits = value.replace(/\D/g, "");
    if (digits.length < 6) return "***";
    const head = digits.slice(0, 3);
    const tail = digits.slice(-3);
    return `${head} *** ${tail}`;
  }

  // Telegram chat ID or other identifier
  if (value.length <= 4) return "***";
  return `***${value.slice(-4)}`;
}
