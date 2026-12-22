import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import type { PublicLoginPage } from "@/shared/schemas/login-page.schema";
import { readApi } from "@/frontend/lib/server-api";
import { authLink } from "@/frontend/features/auth/login/AuthControls";
import { LoginScreen } from "@/frontend/features/auth/login/LoginScreen";
import { SignUpForm } from "@/frontend/features/auth/login/SignUpForm";

export default async function Register() {
  const [t, locale, settings] = await Promise.all([
    getTranslations(),
    getLocale(),
    readApi<PublicLoginPage>("login-page"),
  ]);
  return (
    <main className="grid min-h-dvh">
      <LoginScreen
        settings={settings}
        page="signup"
        locale={locale}
        heading={t("suTitle")}
        subtitle={t("suSubtitle")}
      >
        {settings.signUp ? (
          <SignUpForm />
        ) : (
          <p className="text-center text-base khmer-safe">
            {t("suUnavailable")}
          </p>
        )}
        <p className="text-center text-sm text-stone-600 khmer-safe">
          {t("suHaveAccount")}{" "}
          <Link className={authLink} href={`/${locale}/login`}>
            {t("lpLogin")}
          </Link>
        </p>
      </LoginScreen>
    </main>
  );
}
