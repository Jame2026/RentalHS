import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
export default async function NotFound() {
  const t = await getTranslations();
  return (
    <main className="mx-auto max-w-lg p-12">
      <h1 className="text-2xl mb-5">404 · {t("missing")}</h1>
      <Link
        className="btn btn-primary"
        href={`/${await getLocale()}/dashboard`}
      >
        {t("dashboard")}
      </Link>
    </main>
  );
}
