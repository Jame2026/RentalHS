import { redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { getSession } from "@/backend/auth/session";
import { application } from "@/backend/config/application";
import { DashboardLayout } from "@/frontend/components/layouts/DashboardLayout";
import { SessionProvider } from "@/frontend/providers/SessionProvider";
import { QueryProvider } from "@/frontend/providers/QueryProvider";

export default async function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const session = await getSession();
  const { demo } = application;
  if (!demo && !session) redirect(`/${locale}/login`);
  const t = await getTranslations();
  return (
    <DashboardLayout signedIn={!!session}>
      <nav className="flex flex-wrap gap-2 mb-6">
        {["dashboard", "rooms", "tenants", "invoices"].map((key) => (
          <Link className="btn btn-sm" key={key} href={`/${locale}/${key}`}>
            {t(key)}
          </Link>
        ))}
      </nav>
      <SessionProvider demo={demo} session={session}>
        <QueryProvider>{children}</QueryProvider>
      </SessionProvider>
    </DashboardLayout>
  );
}
