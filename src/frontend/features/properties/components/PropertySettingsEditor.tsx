"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useLocale } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import type { PropertyDetail } from "@/shared/types/property.types";
import { rentalsKey } from "../../tenants/hooks/useTenants";
import { BackLink } from "./BackLink";
import { PropertyFormsManager } from "./PropertyFormsManager";
import { PropertySettingsForm } from "./PropertySettingsForm";

export function PropertySettingsEditor({
  property,
  options,
  manage,
  formId,
}: {
  property?: PropertyDetail;
  manage?: boolean;
  formId?: string;
  options: { id: string; name: string; code: string }[];
}) {
  const t = useTranslations(),
    locale = useLocale(),
    router = useRouter(),
    client = useQueryClient();
  const [notice, setNotice] = useState("");
  const path = "/" + locale + "/settings/properties";
  const suffix = formId ? "&form=" + encodeURIComponent(formId) : "";
  const href = (id: string) => path + "?id=" + encodeURIComponent(id) + suffix;
  if (manage)
    return (
      <PropertyFormsManager
        settingsHref={"/" + locale + "/settings"}
        onUse={({ id }) =>
          router.push(path + "?new=1&form=" + encodeURIComponent(id))
        }
      />
    );
  return (
    <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-3">
      <nav className="flex flex-wrap items-center gap-2 text-sm">
        <BackLink href={"/" + locale + "/settings"} label="settings" />
        <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">
          <button className="btn" onClick={() => router.push(path)}>
            {t("propManageForms")}
          </button>
          {options.length > 0 && (
            <select
              aria-label={t("properties")}
              className="select max-w-full sm:w-56"
              value={property?.id ?? ""}
              onChange={(e) => {
                setNotice("");
                router.push(href(e.target.value));
              }}
            >
              {!property && (
                <option disabled value="">
                  {t("propAdd")}
                </option>
              )}
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} · {o.name}
                </option>
              ))}
            </select>
          )}
          {property && (
            <Link
              className="btn text-base border-base-300 bg-base-100"
              href={path + "?new=1" + suffix}
              onClick={() => setNotice("")}
            >
              {t("propAdd")}
            </Link>
          )}
          <Link
            className="btn text-base border-base-300 bg-base-100"
            href={path + "?records=1"}
          >
            {t("propRecords")}
          </Link>
        </div>
      </nav>
      {notice && (
        <p
          className="rounded-lg border border-base-300 bg-base-100 px-4 py-2 text-sm text-primary-text"
          role="status"
        >
          {notice}
        </p>
      )}
      <PropertySettingsForm
        formId={formId}
        key={property ? property.id + property.version : "create"}
        property={property}
        onChange={() => setNotice("")}
        onSaved={(result) => {
          setNotice(t(result.sample ? "propDemoSaved" : "propSaved"));
          if (!result.sample) {
            client.removeQueries({ queryKey: rentalsKey });
            // A rename can change which property sorts first on the default route.
            if (
              new URLSearchParams(window.location.search).get("id") !==
              result.id
            )
              router.replace(href(result.id), { scroll: false });
            router.refresh();
          }
        }}
      />
    </div>
  );
}
