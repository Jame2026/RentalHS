import type { Locale } from "../shared/constants/locales";

export const sections = [
  "common",
  "shell",
  "auth",
  "dashboard",
  "billing",
  "tenant-ledger",
  "properties",
  "rooms",
  "listings",
  "tenants",
  "contracts",
  "assignments",
  "reports",
  "invoices",
  "invoice-fields",
  "invoice-settings",
  "payments",
  "deposits",
  "notifications",
  "inventory",
  "users",
  "login-page",
  "homepage",
  "summit",
  "numbering",
  "meters",
  "validation",
] as const;

// Keep the existing translation keys available to server and client components.
export async function loadMessages(locale: Locale) {
  const parts = await Promise.all(
    sections.map(async (section) => {
      const file = await import(`../../messages/${locale}/${section}.json`);
      return file.default as Record<string, string>;
    }),
  );
  return Object.assign({}, ...parts) as Record<string, string>;
}
