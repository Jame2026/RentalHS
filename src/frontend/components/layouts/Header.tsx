import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "../common/LanguageSwitcher";
import { ThemeSwitcher } from "../common/ThemeSwitcher";
import { BuildingOffice2Icon } from "../../lib/icons";
import { AuthButton } from "../../features/auth/AuthButton";
export async function Header({ signedIn }: { signedIn: boolean }) {
  const t = await getTranslations();
  return (
    <header className="bg-base-100 border-b border-base-300">
      <div className="mx-auto max-w-6xl px-5 py-4 flex flex-wrap gap-2 items-center">
        <BuildingOffice2Icon className="size-8 text-primary-text" />
        <span className="mr-auto text-xl font-semibold">{t("brand")}</span>
        <ThemeSwitcher />
        <LanguageSwitcher />
        {signedIn && <AuthButton signedIn />}
      </div>
    </header>
  );
}
