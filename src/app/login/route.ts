import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";

// Auth.js knows one login address. Send it to the visitor's language and keep
// only the error code.
export function GET(request: NextRequest) {
  const saved = request.cookies.get("locale")?.value;
  const locale = hasLocale(routing.locales, saved)
    ? saved
    : routing.defaultLocale;
  const error = request.nextUrl.searchParams.get("error");
  redirect(
    `/${locale}/login` + (error ? "?error=" + encodeURIComponent(error) : ""),
  );
}
