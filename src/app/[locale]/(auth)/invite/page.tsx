import { getTranslations } from "next-intl/server";
import { PasswordForm } from "@/frontend/features/auth/PasswordForm";
import { RecoveryScreen } from "@/frontend/features/auth/login/RecoveryScreen";

// The invited user sets their own password from the emailed link.
export default async function Invitation() {
  const t = await getTranslations();
  return (
    <RecoveryScreen
      heading={t("usrInviteTitle")}
      subtitle={t("newPasswordHelp")}
    >
      <PasswordForm mode="invite" />
    </RecoveryScreen>
  );
}
