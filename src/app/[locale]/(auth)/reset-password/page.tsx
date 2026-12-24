import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { PasswordForm } from "@/frontend/features/auth/PasswordForm";
import { authLink } from "@/frontend/features/auth/login/AuthControls";
import { RecoveryScreen } from "@/frontend/features/auth/login/RecoveryScreen";

export default async function ResetPassword() {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  return (
    <RecoveryScreen heading={t("reset")} subtitle={t("newPasswordHelp")}>
      <PasswordForm mode="reset" />
      <p className="text-center text-sm khmer-safe">
        <Link className={authLink} href={`/${locale}/forgot-password`}>
          {t("newLink")}
        </Link>
      </p>
    </RecoveryScreen>
  );
}
