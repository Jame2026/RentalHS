"use client";
import { signOut } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";

export function SignOutButton({ className = "btn" }: { className?: string }) {
  const locale = useLocale();
  const t = useTranslations();
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        await signOut({ redirectTo: `/${locale}/login` });
      }}
    >
      <button className={className}>{t("logout")}</button>
    </form>
  );
}
