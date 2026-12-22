import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { ConfirmEmail } from "@/frontend/features/auth/ConfirmEmail";

export default async function VerifyEmail() {
  const t = await getTranslations();
  return (
    <main className="panel max-w-lg mx-auto my-16 grid gap-5 p-8">
      <h1 className="text-2xl khmer-safe">{t("usrVerifyTitle")}</h1>
      <ConfirmEmail />
      <Link className="link" href={`/${await getLocale()}/login`}>
        {t("signIn")}
      </Link>
    </main>
  );
}
