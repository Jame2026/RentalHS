"use client";
import { signIn, signOut } from "next-auth/react";
import { useTranslations, useLocale } from "next-intl";
export function AuthButton({
  signedIn = false,
  className,
}: {
  signedIn?: boolean;
  className?: string;
}) {
  const locale = useLocale();
  const t = useTranslations();
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (signedIn) await signOut({ redirectTo: `/${locale}/login` });
        else await signIn("github", { redirectTo: `/${locale}/dashboard` });
      }}
    >
      <button className={className ?? (signedIn ? "btn" : "btn btn-primary")}>
        {t(signedIn ? "logout" : "login")}
      </button>
    </form>
  );
}
