import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { PasswordForm } from "@/frontend/features/auth/PasswordForm";

// The invited user sets their own password from the emailed link.
export default async function Invitation() {
  const t = await getTranslations();
  return (
    <main className="panel max-w-lg mx-auto my-16 grid gap-5 p-8">
      <h1 className="text-2xl khmer-safe">{t("usrInviteTitle")}</h1>
      <PasswordForm mode="invite" />
      <Link className="link" href={`/${await getLocale()}/login`}>
        {t("signIn")}
      </Link>
    </main>
  );
}
