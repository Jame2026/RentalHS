import { locales, defaultLocale } from "@/shared/constants/locales";
import { defineRouting } from "next-intl/routing";
export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: "always",
  localeCookie: { name: "locale", sameSite: "lax", path: "/" },
});
