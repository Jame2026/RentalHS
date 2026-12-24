import { getTranslations } from "next-intl/server";
import { PasswordForm } from "@/frontend/features/auth/PasswordForm";
import { authLink } from "@/frontend/features/auth/login/AuthControls";
import { RecoveryScreen } from "@/frontend/features/auth/login/RecoveryScreen";

export default async function ForgotPassword() {
  const t = await getTranslations();
  return (
    <RecoveryScreen heading={t("forgot")} subtitle={t("forgotHelp")}>
      <PasswordForm mode="sendLink" />
      <p className="text-center text-sm khmer-safe">
        <a className={authLink} href="https://github.com/password_reset">
          {t("githubReset")}
        </a>
      </p>
    </RecoveryScreen>
  );
}
