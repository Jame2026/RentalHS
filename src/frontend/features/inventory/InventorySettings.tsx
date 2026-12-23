"use client";
import { FieldOptions } from "./components/FieldOptions";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { BackLink } from "../properties/components/BackLink";
import { PropertyFormsManager } from "../properties/components/PropertyFormsManager";
import {
  usePropertyForms,
  formName,
} from "../properties/components/usePropertyForms";
import {
  AssetFormModal,
  type AssetRoomOption,
} from "./components/AssetFormModal";
import { ItemFormModal } from "./components/ItemFormModal";
import type { InventoryList } from "@/shared/types/inventory.types";

export type InventoryOptions = {
  demo?: boolean;
  list: Pick<InventoryList, "managed" | "categories" | "suggestions">;
  assetManaged: InventoryList["managed"];
  assetRooms: AssetRoomOption[];
};

export function InventorySettings({
  showChoices,
  initialProperty,
  kind,
  formId,
  options,
}: {
  showChoices: boolean;
  initialProperty?: string;
  kind: "stock" | "asset";
  formId?: string;
  options: InventoryOptions;
}) {
  const t = useTranslations(),
    locale = useLocale(),
    router = useRouter();
  const [selection, setSelection] = useState(formId);
  const [saved, setSaved] = useState(0);
  const catalog = usePropertyForms(kind);
  const settings = "/" + locale + "/settings";
  const base = settings + "/inventory";
  const stock = kind === "stock";
  const path = stock ? base : base + "?tab=assets";
  const records = "/" + locale + "/inventory" + (stock ? "" : "?tab=assets");
  const { list, assetManaged, assetRooms } = options;
  const properties = stock ? list.managed : assetManaged;
  const active = catalog.data?.forms.filter((f) => f.enabled) ?? [];
  const template = active.find((f) => f.id === selection) ?? active[0];
  const tabs = (
    <nav aria-label={t("inventory")} className="flex flex-wrap gap-2">
      {(["stock", "asset"] as const).map((tab) => (
        <Link
          key={tab}
          className={
            "btn btn-sm " +
            (!showChoices && kind === tab ? "btn-primary" : "btn-outline")
          }
          aria-current={!showChoices && kind === tab ? "page" : undefined}
          href={tab === "stock" ? base : base + "?tab=assets"}
        >
          {t(tab === "stock" ? "invTabStock" : "invTabAssets")}
        </Link>
      ))}
      <Link
        className={
          "btn btn-sm " + (showChoices ? "btn-primary" : "btn-outline")
        }
        aria-current={showChoices ? "page" : undefined}
        href={base + "?tab=choices"}
      >
        {t("invChoices")}
      </Link>
    </nav>
  );
  if (showChoices)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <BackLink href={settings} label="settings" />
        <h1 className="text-2xl font-semibold">{t("invSettings")}</h1>
        {tabs}
        <FieldOptions options={options} initialProperty={initialProperty} />
      </div>
    );
  if (!formId || !properties.length)
    return (
      <PropertyFormsManager
        kind={kind}
        settingsHref={settings}
        useDisabled={!properties.length ? t("invNeedProperty") : undefined}
        tabs={tabs}
        onUse={({ id }) =>
          router.push(
            path + (stock ? "?" : "&") + "form=" + encodeURIComponent(id),
          )
        }
      />
    );
  const props = {
    properties,
    layout: "page" as const,
    hidden: template?.hidden,
    onClose: () => router.push(path),
    onSaved: () => {
      setSaved((n) => n + 1);
      router.refresh();
    },
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <nav className="flex flex-wrap items-center gap-2 text-sm">
        <BackLink href={settings} label="settings" />
        <div className="ml-auto flex flex-wrap gap-2">
          <Link className="btn" href={path}>
            {t("propManageForms")}
          </Link>
          <Link className="btn border-base-300 bg-base-100" href={records}>
            {t("inventory")}
          </Link>
        </div>
      </nav>
      {saved > 0 && (
        <Alert tone="success">{t(stock ? "invSaved" : "assetSaved")}</Alert>
      )}
      {catalog.isError ? (
        <Alert>{t("propLoadError")}</Alert>
      ) : !catalog.data ? (
        <span className="loading loading-spinner" />
      ) : !template ? (
        <Alert tone="info">{t("propNoForms")}</Alert>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-semibold">
              {t(stock ? "invAddItem" : "assetAdd")}
            </h1>
            <label className="flex items-center gap-2 text-sm font-semibold">
              {t("invFormPicker")}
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
          </div>
          {stock ? (
            <ItemFormModal
              key={template.id + ":" + saved}
              {...props}
              item={null}
              suggestions={list.suggestions}
              categories={list.categories}
            />
          ) : (
            <AssetFormModal
              key={template.id + ":" + saved}
              {...props}
              rooms={assetRooms}
            />
          )}
        </>
      )}
    </div>
  );
}
