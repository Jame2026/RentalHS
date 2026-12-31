// One value holds either a username or a numeric ID, never both.
// Accepts "name", "@name", "t.me/name" or an ID, and returns what is stored.
export function parseTelegram(value: string): string | null {
  const text = value
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\//i, "")
    .replace(/^@/, "")
    .replace(/\/$/, "");
  // IDs never start with 0, which also keeps local phone numbers out.
  if (/^[1-9]\d{4,14}$/.test(text)) return text;
  return /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(text) ? text : null;
}

// A link by ID only opens inside the Telegram app, and not for everyone.
// A message is only typed in advance for usernames, and the visitor sends it.
export function telegramLink(stored: string, message = ""): string | null {
  const value = parseTelegram(stored);
  if (!value) return null;
  if (/^\d+$/.test(value)) return `tg://user?id=${value}`;
  const draft = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://t.me/${value}${draft}`;
}
