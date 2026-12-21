import { createTranslator } from "next-intl";
import { loadMessages } from "../../i18n/messages";
import {
  defaultLocale,
  locales,
  type Locale,
} from "@/shared/constants/locales";
import { currentRequest } from "../server/request-context";

// Express handles exports without a Next.js rendering context.
export function getLocale(): Locale {
  const cookie = currentRequest()?.headers.get("cookie") ?? "";
  const value = /(?:^|;\s*)locale=([^;]*)/.exec(cookie)?.[1];
  return locales.find((locale) => locale === value) ?? defaultLocale;
}

export async function getTranslations({
  locale = getLocale(),
}: { locale?: Locale } = {}) {
  return createTranslator({ locale, messages: await loadMessages(locale) });
}
