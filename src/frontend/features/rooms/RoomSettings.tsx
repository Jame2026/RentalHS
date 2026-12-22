"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import type { RoomFormOptions } from "@/shared/types/property.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { PropertyFormsManager } from "../properties/components/PropertyFormsManager";
import {
  formName,
  usePropertyForms,
} from "../properties/components/usePropertyForms";
import { BackLink } from "../properties/components/BackLink";
import { rentalsKey } from "../tenants/hooks/useTenants";
import { RoomForm } from "./RoomForm";

/** Settings → Room settings: manage room forms, or add a room with one. */
export function RoomSettings({
  options,
  formId,
}: {
  options: RoomFormOptions;
  formId?: string;
}) {
  const t = useTranslations(),
    locale = useLocale(),
    router = useRouter(),
    client = useQueryClient();
  const path = "/" + locale + "/settings/rooms";
  const recordsHref = "/" + locale + "/rooms";
  const settingsHref = "/" + locale + "/settings";
  const catalog = usePropertyForms("room");
  const [selection, setSelection] = useState(formId);
  const [saved, setSaved] = useState(0);
  const noProperty = options.properties.length
    ? undefined
    : t("roomNeedProperty");
  if (!formId || noProperty)
    return (
      <PropertyFormsManager
        kind="room"
        settingsHref={settingsHref}
        useDisabled={noProperty}
        onUse={({ id }) =>
          router.push(path + "?form=" + encodeURIComponent(id))
        }
      />
    );
  const active = catalog.data?.forms.filter((f) => f.enabled) ?? [];
  const template = active.find((f) => f.id === selection) ?? active[0];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <nav className="flex flex-wrap items-center gap-2 text-sm">
        <BackLink href={settingsHref} label="settings" />
        <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">
          <button className="btn" onClick={() => router.push(path)}>
            {t("propManageForms")}
          </button>
          <Link className="btn border-base-300 bg-base-100" href={recordsHref}>
            {t("roomRecords")}
          </Link>
        </div>
      </nav>
      {saved > 0 && <Alert tone="success">{t("roomSaved")}</Alert>}
      {catalog.isError ? (
        <Alert>{t("propLoadError")}</Alert>
      ) : !catalog.data ? (
        <span className="loading loading-spinner" />
      ) : !template ? (
        <Alert tone="info">{t("propNoForms")}</Alert>
      ) : (
        <RoomForm
          // A fresh form after each save, ready for the next room.
          key={template.id + ":" + saved}
          layout="page"
          options={options}
          hidden={template.hidden}
          toolbar={
            <label className="flex items-center gap-2 text-sm font-semibold">
              {t("roomFormPicker")}
              <select
                className="select w-48 max-w-full font-normal"
                value={template.id}
                onChange={(e) => setSelection(e.target.value)}
              >
                {active.map((f) => (
                  <option key={f.id} value={f.id}>
                    {formName(f, t("propStandardForm"))}
                  </option>
                ))}
              </select>
            </label>
          }
          onClose={() => router.push(path)}
          onSaved={() => {
            setSaved((n) => n + 1);
            client.removeQueries({ queryKey: rentalsKey });
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
