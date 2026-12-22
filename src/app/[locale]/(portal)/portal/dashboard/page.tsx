import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/frontend/lib/server-api";
import { BuildingOutlineIcon, HomeIcon } from "@/frontend/lib/icons";
import { LanguageSwitcher } from "@/frontend/components/common/LanguageSwitcher";
import { SignOutButton } from "@/frontend/features/auth/SignOutButton";
import { BecomeOwnerForm } from "@/frontend/features/portal/BecomeOwnerForm";

const iconStyle =
  "size-11 shrink-0 rounded-lg bg-tint-primary p-2 text-primary-text";

// Home for an account without a business: rent a home, or become an owner.
export default async function PersonalHome() {
  const [t, locale, { session, profile }] = await Promise.all([
    getTranslations(),
    getLocale(),
    getViewer(),
  ]);
  if (!profile) redirect(`/${locale}/login`);
  return (
    <main className="mx-auto grid max-w-4xl gap-6 p-5 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl khmer-safe">
          {t("ptWelcome", { name: profile.name || t("guest") })}
        </h1>
        <div className="flex gap-2">
          <LanguageSwitcher />
          {session && <SignOutButton />}
        </div>
      </header>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <section className="panel grid gap-3 p-5">
          <HomeIcon aria-hidden="true" className={iconStyle} />
          <h2 className="text-lg khmer-safe">{t("ptRent")}</h2>
          <p className="text-secondary-text khmer-safe">{t("ptRentHelp")}</p>
        </section>
        <section className="panel grid gap-3 p-5">
          <BuildingOutlineIcon aria-hidden="true" className={iconStyle} />
          <h2 className="text-lg khmer-safe">{t("ptOwn")}</h2>
          <p className="text-secondary-text khmer-safe">{t("ptOwnHelp")}</p>
          {profile.workspace ? (
            <Link
              className="btn btn-primary justify-self-start"
              href={`/${locale}/dashboard`}
            >
              {t("dashboard")}
            </Link>
          ) : (
            <BecomeOwnerForm />
          )}
        </section>
      </div>
    </main>
  );
}
