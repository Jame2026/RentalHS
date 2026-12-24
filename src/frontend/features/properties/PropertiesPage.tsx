"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { rentalsKey } from "../tenants/hooks/useTenants";
import { PropertyActions } from "./components/PropertyActions";
import { useLocale, useTranslations } from "next-intl";
import type {
  PropertyExportRecord,
  PropertyList,
} from "@/shared/types/property.types";
import {
  propertyStatuses,
  type PropertyInput,
} from "@/shared/schemas/property.schema";
import { ExcelActions } from "./excel/ExcelActions";
import { SettingsWorkbook } from "./components/SettingsWorkbook";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DataTable } from "@/frontend/components/ui/DataTable";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { SearchBar } from "@/frontend/components/common/SearchBar";
import { PlusIcon } from "@/frontend/lib/icons";
import { Select } from "@/frontend/components/ui/Select";
import { BackLink } from "./components/BackLink";
import { PropertyStatusBadge } from "./components/PropertyStatusBadge";

const PropertyForm = dynamic(() =>
  import("./components/PropertyForm").then((m) => m.PropertyForm),
);
const PropertySettingsForm = dynamic(() =>
  import("./components/PropertySettingsForm").then(
    (m) => m.PropertySettingsForm,
  ),
);

let detailWarmed = false;

export function PropertiesPage({
  list,
  settings,
  exportRecords,
}: {
  list: PropertyList;
  settings: boolean;
  exportRecords?: PropertyExportRecord[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const Editor = settings ? PropertySettingsForm : PropertyForm;
  const client = useQueryClient();
  const [adding, setAdding] = useState<PropertyInput | true | false>(false);
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const term = query.trim().toLowerCase();
  const rows = list.rows.filter(
    (row) =>
      (!status || row.status === status) &&
      (!term ||
        [row.code, row.name, row.nameKm ?? "", row.address, t("propType_" + row.type)].some(
          (value) => value.toLowerCase().includes(term),
        )),
  );
  const base = `/${locale}/properties`;
  const listPath = settings ? `/${locale}/settings/properties` : base;
  function saved(message: string, sample: boolean) {
    setNotice(t(sample ? "propDemoSaved" : message));
    if (sample) return;
    client.removeQueries({ queryKey: rentalsKey });
    router.refresh();
  }
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "development" ||
      !list.rows.length ||
      detailWarmed
    )
      return;
    // All records share the same [id] route. Compile it without sending a real ID or session.
    detailWarmed = true;
    void fetch(`${base}/demo`, {
      method: "HEAD",
      credentials: "omit",
      redirect: "manual",
    }).catch(() => {
      detailWarmed = false;
    });
  }, [base, list.rows.length]);
  const tabs = [
    {
      label: settings ? "propRecords" : "propActive",
      href: settings ? listPath + "?records=1" : listPath,
      current: !list.archived,
    },
    {
      label: "propArchived",
      href: listPath + "?archived=1",
      current: list.archived,
    },
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {settings && (
        <BackLink
          href={list.canCreate ? listPath : `/${locale}/settings`}
          label={list.canCreate ? "propSettings" : "settings"}
        />
      )}
      <PageHeader
        title={t(settings ? "propRecords" : "properties")}
        subtitle={settings ? t("propSettingsHint") : undefined}
        actions={
          <>
            {settings ? (
              <SettingsWorkbook canCreate={list.canCreate} onSaved={saved} />
            ) : (
              <ExcelActions
                list={list}
                exportRecords={exportRecords}
                apply={(data) => {
                  if (list.canCreate && data.sheet === "Property")
                    setAdding(data.values);
                }}
              />
            )}
            {list.canCreate && (
              <Button className="btn-primary" onClick={() => setAdding(true)}>
                <PlusIcon aria-hidden="true" className="size-4" />
                {t("propAdd")}
              </Button>
            )}
          </>
        }
      />
      {list.sample && <Alert tone="info">{t("propSample")}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      <section className="panel min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <nav aria-label={t("status")} className="flex flex-wrap gap-2">
            {tabs.map(({ label, href, current }) => (
              <Link
                key={label}
                href={href}
                aria-current={current ? "page" : undefined}
                className={`btn btn-sm ${current ? "btn-primary" : "border-base-300 bg-base-100"}`}
              >
                {t(label)}
              </Link>
            ))}
          </nav>
          {settings && !list.archived && (
            <Select
              className="w-full sm:ml-auto sm:w-56"
              aria-label={t("propStatus")}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">{t("allStatuses")}</option>
              {propertyStatuses.map((value) => (
                <option key={value} value={value}>
                  {t("propStatus_" + value)}
                </option>
              ))}
            </Select>
          )}
          <div className="w-full sm:w-64">
            <SearchBar
              value={query}
              onChange={setQuery}
              label={t("propSearch")}
            />
          </div>
        </div>
        <div className="border-t border-base-300">
          {!rows.length ? (
            <EmptyState>
              {t(
                term || status
                  ? "propNoMatch"
                  : list.archived
                    ? "propNoneArchived"
                    : "propNone",
              )}
            </EmptyState>
          ) : settings ? (
            <ul className="divide-y divide-base-300">
              {rows.map((row) => {
                const href =
                  base + "/" + encodeURIComponent(row.id) + "?settings=1";
                return (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center gap-3 p-4"
                  >
                    <div className="min-w-0 flex-auto basis-64 break-words">
                      <Link
                        className="font-semibold text-primary-text hover:underline khmer-safe"
                        href={href}
                      >
                        {row.name}
                      </Link>
                      <p className="text-sm text-secondary-text khmer-safe">
                        {[row.code, t("propType_" + row.type), row.address]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <PropertyStatusBadge
                      status={row.status}
                      archived={row.archived}
                    />
                    <PropertyActions row={row} onSaved={saved} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <DataTable
              className="min-w-[720px] text-sm"
              columns={[
                { key: "code", label: t("propCode") },
                { key: "name", label: t("propName") },
                { key: "type", label: t("propType") },
                { key: "status", label: t("status") },
                { key: "rooms", label: t("rooms"), align: "end" },
                { key: "occupied", label: t("occupied"), align: "end" },
                { key: "available", label: t("available"), align: "end" },
                { key: "maintenance", label: t("maintenance"), align: "end" },
              ]}
            >
              {rows.map((row) => (
                // The name's link covers the row, so all of it opens the
                // property and there is still one link for the keyboard.
                <tr key={row.id} className="relative hover:bg-base-200">
                  <td className="whitespace-nowrap">{row.code}</td>
                  <td>
                    <Link
                      className="link link-primary font-medium text-primary-text no-underline outline-none after:absolute after:inset-0 hover:underline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary khmer-safe"
                      href={`${base}/${encodeURIComponent(row.id)}`}
                    >
                      {row.name}
                    </Link>
                    <span className="block text-xs text-secondary-text khmer-safe">
                      {row.address}
                    </span>
                  </td>
                  <td className="khmer-safe">{t("propType_" + row.type)}</td>
                  <td className="whitespace-nowrap">
                    <PropertyStatusBadge
                      status={row.status}
                      archived={row.archived}
                    />
                  </td>
                  {(
                    ["rooms", "occupied", "available", "maintenance"] as const
                  ).map((key) => (
                    <td key={key} className="text-right tabular-nums">
                      {row[key]}
                    </td>
                  ))}
                </tr>
              ))}
            </DataTable>
          )}
        </div>
      </section>
      {adding && (
        <Editor
          initial={adding === true ? undefined : adding}
          onClose={() => setAdding(false)}
          onSaved={(result) => {
            setAdding(false);
            if (settings || result.sample) saved("propSaved", result.sample);
            else router.push(`${base}/${encodeURIComponent(result.id)}`);
          }}
        />
      )}
    </div>
  );
}
