import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import {
  BuildingOutlineIcon,
  BuildingStorefrontIcon,
} from "@/frontend/lib/icons";

const cards = [
  {
    id: "property-settings",
    path: "properties",
    icon: BuildingOutlineIcon,
    title: "propSettings",
    hint: "propSettingsHint",
  },
  {
    id: "room-settings",
    path: "rooms",
    icon: BuildingStorefrontIcon,
    title: "roomSettings",
    hint: "roomSettingsHint",
  },
] as const;

export default async function Settings() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  return (
    <div className="grid gap-5">
      <PageHeader title={t("settings")} />
      <div className="grid gap-4 md:grid-cols-2 xl:max-w-5xl">
        {cards.map(({ id, path, icon: Icon, title, hint }) => (
          <Link
            key={id}
            href={`/${locale}/settings/${path}`}
            aria-labelledby={id + "-title"}
            aria-describedby={id + "-description"}
            className="panel flex items-start gap-4 p-5 hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Icon
              aria-hidden="true"
              className="size-11 shrink-0 rounded-lg bg-tint-primary p-2 text-primary-text"
            />
            <div>
              <h2
                id={id + "-title"}
                className="text-lg font-semibold khmer-safe"
              >
                {t(title)}
              </h2>
              <p
                id={id + "-description"}
                className="mt-1 text-sm text-secondary-text khmer-safe"
              >
                {t(hint)}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
