import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import {
  BuildingOutlineIcon,
  BuildingStorefrontIcon,
  ArchiveBoxIcon,
  DocumentCurrencyDollarIcon,
  DocumentDuplicateIcon,
  HashtagIcon,
  PaintBrushIcon,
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
  {
    id: "inventory-settings",
    path: "inventory",
    icon: ArchiveBoxIcon,
    title: "invSettings",
    hint: "invSettingsHint",
  },
  {
    id: "invoice-settings",
    path: "invoices",
    icon: DocumentDuplicateIcon,
    title: "invoiceSettingsTitle",
    hint: "invoiceSettingsHint",
  },
  {
    id: "numbering-settings",
    path: "numbering",
    icon: HashtagIcon,
    title: "numTitle",
    hint: "numHint",
  },
  {
    id: "exchange-rate-settings",
    path: "exchange-rate",
    icon: DocumentCurrencyDollarIcon,
    title: "fxTitle",
    hint: "fxHint",
  },
  {
    id: "login-page-settings",
    path: "login-page",
    icon: PaintBrushIcon,
    title: "lpTitle",
    hint: "lpHint",
  },
  {
    id: "homepage-settings",
    path: "homepage",
    icon: PaintBrushIcon,
    title: "hpTitle",
    hint: "hpHint",
  },
] as const;

// The API decides who may change these settings; others do not see the card.
const mayOpen = (path: string) =>
  readApi(path).then(
    () => true,
    (error: unknown) => {
      if (error instanceof ApiReadError) return false;
      throw error;
    },
  );

export default async function Settings() {
  const [locale, t, loginPage, homepage, numbering, rate, invoices] =
    await Promise.all([
      getLocale(),
      getTranslations(),
      mayOpen("login-page/settings"),
      mayOpen("homepage/settings"),
      mayOpen("document-numbers"),
      mayOpen("exchange-rate"),
      mayOpen("invoice-settings"),
    ]);
  const visible = cards.filter(
    ({ path }) =>
      (path !== "login-page" || loginPage) &&
      (path !== "homepage" || homepage) &&
      (path !== "numbering" || numbering) &&
      (path !== "invoices" || invoices) &&
      (path !== "exchange-rate" || rate),
  );
  return (
    <div className="grid gap-5">
      <PageHeader title={t("settings")} />
      <div className="grid gap-4 md:grid-cols-2 xl:max-w-5xl">
        {visible.map(({ id, path, icon: Icon, title, hint }) => (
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
