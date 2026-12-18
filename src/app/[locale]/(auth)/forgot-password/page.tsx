import { getTranslations, getLocale } from "next-intl/server";
import Link from "next/link";
export default async function Recovery() {
  const t = await getTranslations();
  return (
    <main className="panel max-w-lg mx-auto my-16 grid gap-5 p-8">
      <h1 className="text-2xl">{t("forgot")}</h1>
      <p>{t("recovery")}</p>
      <a className="btn btn-primary" href="https://github.com/password_reset">
        {t("reset")}
      </a>
      <Link className="link" href={`/${await getLocale()}/login`}>
        {t("login")}
      </Link>
    </main>
  );
}
