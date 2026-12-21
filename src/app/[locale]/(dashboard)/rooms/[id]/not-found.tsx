import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState } from "@/frontend/components/ui/EmptyState";

export default async function NotFound() {
  const t = await getTranslations();
  return (
    <section className="panel p-8">
      <EmptyState>
        <span className="khmer-safe">{t("roomMissing")}</span>
        <Link
          className="btn btn-primary mx-auto mt-4 flex w-fit"
          href={`/${await getLocale()}/properties`}
        >
          {t("properties")}
        </Link>
      </EmptyState>
    </section>
  );
}
