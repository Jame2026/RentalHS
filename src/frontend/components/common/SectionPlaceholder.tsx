import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
export async function SectionPlaceholder({
  section,
  portal = false,
}: {
  section: string;
  portal?: boolean;
}) {
  const t = await getTranslations();
  const locale = await getLocale();
  return (
    <section className="panel p-8 grid gap-4 max-w-xl mx-auto my-8">
      {portal && <p>{t("portal")}</p>}
      <h1 className="text-2xl">{t(section)}</h1>
      <p>{t("pending")}</p>
      {!portal && (
        <Link className="link" href={`/${locale}/dashboard`}>
          {t("dashboard")}
        </Link>
      )}
    </section>
  );
}
