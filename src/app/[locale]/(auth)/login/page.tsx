import { getTranslations, getLocale } from "next-intl/server";
import Link from "next/link";
import { AuthButton } from "@/frontend/features/auth/AuthButton";
import { DashboardLayout } from "@/frontend/components/layouts/DashboardLayout";
import { application } from "@/backend/config/application";
import { getSession } from "@/backend/auth/session";
export default async function Login() {
  const t = await getTranslations();
  const locale = await getLocale();
  const session = await getSession();
  return (
    <DashboardLayout signedIn={!!session}>
      <section className="panel max-w-md mx-auto p-8 grid gap-5">
        <h1 className="text-2xl">{t("brand")}</h1>
        {application.demo || session ? (
          <Link className="btn btn-primary" href={`/${locale}/dashboard`}>
            {t("dashboard")}
          </Link>
        ) : (
          <AuthButton />
        )}
        <Link className="link" href={`/${locale}/forgot-password`}>
          {t("forgot")}
        </Link>
      </section>
    </DashboardLayout>
  );
}
