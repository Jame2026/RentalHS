"use client";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { BuildingOffice2Icon } from "../../lib/icons";
import { currentItem } from "../../lib/navigation";

// Names the property the account works in and the open section, so both stay
// visible while the page scrolls.
export function HeaderContext({ properties }: { properties: string[] }) {
  const t = useTranslations();
  const item = currentItem(usePathname(), useLocale());
  const property =
    properties.length > 1
      ? t("propertiesAssigned", { count: String(properties.length) })
      : (properties[0] ?? t("noProperty"));
  return (
    <p className="flex min-w-0 items-center gap-2 border-t border-base-300 px-3 py-1.5 text-sm sm:px-6">
      <BuildingOffice2Icon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted"
      />
      <span className="sr-only">{t("currentProperty")}: </span>
      <span
        className="truncate text-secondary-text khmer-safe"
        title={properties.join(", ") || undefined}
      >
        {property}
      </span>
      {item && (
        <>
          <span aria-hidden="true" className="text-muted">
            /
          </span>
          <span className="shrink-0 font-semibold khmer-safe">
            {t(item.label)}
          </span>
        </>
      )}
    </p>
  );
}
