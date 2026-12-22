import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import type { PublicLoginPage } from "@/shared/schemas/login-page.schema";
import { getViewer, readApi } from "@/frontend/lib/server-api";
import { LoginForm } from "@/frontend/features/auth/login/LoginForm";
import { LoginScreen } from "@/frontend/features/auth/login/LoginScreen";
import { socialOptions } from "@/frontend/features/auth/login/socialOptions";

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const [t, locale, { error }, { session, demo }, settings] = await Promise.all(
    [
      getTranslations(),
      getLocale(),
      searchParams,
      getViewer(),
      readApi<PublicLoginPage>("login-page"),
    ],
  );
  // Set by Auth.js after a refused Google, Apple or GitHub sign-in.
  const denied = error === "AccessDenied" ? "lpDenied" : "authFailed";
  return (
    <main className="grid min-h-dvh">
      <LoginScreen settings={settings} locale={locale}>
        {demo || session ? (
          <Link
            className="btn h-12 rounded-[14px] border-0 bg-(--login-primary) text-base text-white"
            href={`/${locale}/dashboard`}
          >
            {t("dashboard")}
          </Link>
        ) : (
          <LoginForm
            social={socialOptions(settings, settings.providers)}
            initialError={error ? denied : undefined}
          />
        )}
      </LoginScreen>
    </main>
  );
}
