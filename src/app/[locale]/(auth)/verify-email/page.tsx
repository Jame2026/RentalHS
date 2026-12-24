import { getTranslations } from "next-intl/server";
import { ConfirmEmail } from "@/frontend/features/auth/ConfirmEmail";
import { RecoveryScreen } from "@/frontend/features/auth/login/RecoveryScreen";

export default async function VerifyEmail() {
  const t = await getTranslations();
  return (
    <RecoveryScreen
      heading={t("usrVerifyTitle")}
      subtitle={t("usrVerifyIntro")}
    >
      <ConfirmEmail />
    </RecoveryScreen>
  );
}
