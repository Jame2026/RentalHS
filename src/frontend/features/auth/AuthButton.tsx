import { signIn, signOut } from "@/backend/modules/auth";
import { getTranslations, getLocale } from "next-intl/server";
export async function AuthButton({
  signedIn = false,
  className,
}: {
  signedIn?: boolean;
  className?: string;
}) {
  const locale = await getLocale();
  const t = await getTranslations();
  return (
    <form
      action={async () => {
        "use server";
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
