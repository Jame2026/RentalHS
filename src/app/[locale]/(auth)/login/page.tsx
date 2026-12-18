import { getTranslations, getLocale } from "next-intl/server";
import Link from "next/link";
import { AuthButton } from "@/frontend/features/auth/AuthButton";
import { DashboardLayout } from "@/frontend/components/layouts/DashboardLayout";
import { application } from "@/backend/config/application";
import { getAccountSession } from "@/backend/auth/session";
import { PasswordForm } from "@/frontend/features/auth/PasswordForm";
export default async function Login() {
  const t = await getTranslations();
  const locale = await getLocale();
  const session = await getAccountSession();
  return (
    <DashboardLayout signedIn={!!session}>
      <section className="panel max-w-md mx-auto p-8 grid gap-5">
        <h1 className="text-2xl">{t("brand")}</h1>
        {application.demo || session?.user?.id === application.ownerId ? (
          <Link className="btn btn-primary" href={`/${locale}/dashboard`}>
            {t("dashboard")}
          </Link>
        ) : session ? (
          <p>{t("noDashboard")}</p>
        ) : (
          <>
            <PasswordForm mode="signIn" />
            <AuthButton />
          </>
        )}
        <Link className="link" href={`/${locale}/forgot-password`}>
          {t("forgot")}
        </Link>
      </section>
    </DashboardLayout>
  );
}
