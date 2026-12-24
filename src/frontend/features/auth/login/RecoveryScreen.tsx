import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import type { PublicLoginPage } from "@/shared/schemas/login-page.schema";
import { readApi } from "@/frontend/lib/server-api";
import { authLink } from "./AuthControls";
import { LoginScreen } from "./LoginScreen";

/** Password and email-link pages in the sign-in layout, with a way back to it. */
export async function RecoveryScreen({
  heading,
  subtitle,
  children,
}: {
  heading: string;
  subtitle: string;
  children: ReactNode;
}) {
  const [t, locale, settings] = await Promise.all([
    getTranslations(),
    getLocale(),
    readApi<PublicLoginPage>("login-page"),
  ]);
  return (
    <main className="grid min-h-dvh">
      <LoginScreen
        settings={settings}
        locale={locale}
        heading={heading}
        subtitle={subtitle}
      >
        {children}
        <p className="text-center text-sm khmer-safe">
          <Link className={authLink} href={`/${locale}/login`}>
            {t("backToLogin")}
          </Link>
        </p>
      </LoginScreen>
    </main>
  );
}
