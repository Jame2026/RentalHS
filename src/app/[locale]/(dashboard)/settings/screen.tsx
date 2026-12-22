import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { BuildingOutlineIcon } from "@/frontend/lib/icons";

export default async function Settings() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  return (
    <div className="grid gap-5">
      <PageHeader title={t("settings")} />
      <Link
        href={`/${locale}/settings/properties`}
        aria-labelledby="property-settings-title"
        aria-describedby="property-settings-description"
        className="panel flex max-w-xl items-start gap-4 p-5 hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
      >
        <BuildingOutlineIcon
          aria-hidden="true"
          className="size-11 shrink-0 rounded-lg bg-[#EEF2F6] p-2 text-[#1E3A5F]"
        />
        <div>
          <h2
            id="property-settings-title"
            className="text-lg font-semibold khmer-safe"
          >
            {t("propSettings")}
          </h2>
          <p
            id="property-settings-description"
            className="mt-1 text-sm text-secondary-text khmer-safe"
          >
            {t("propSettingsHint")}
          </p>
        </div>
      </Link>
    </div>
  );
}
