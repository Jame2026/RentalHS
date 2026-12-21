"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type {
  PropertyExportRecord,
  PropertyList,
} from "@/shared/types/property.types";
import type { PropertyInput } from "@/shared/schemas/property.schema";
import { ExcelActions } from "./excel/ExcelActions";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DataTable } from "@/frontend/components/ui/DataTable";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { SearchBar } from "@/frontend/components/common/SearchBar";
import { PlusIcon } from "@/frontend/lib/icons";
import { PropertyStatusBadge } from "./components/PropertyStatusBadge";

const PropertyForm = dynamic(() =>
  import("./components/PropertyForm").then((m) => m.PropertyForm),
);

let detailWarmed = false;

export function PropertiesPage({
  list,
  exportRecords,
}: {
  list: PropertyList;
  exportRecords?: PropertyExportRecord[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [adding, setAdding] = useState<PropertyInput | true | false>(false);
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const rows = term
    ? list.rows.filter((row) =>
        [row.code, row.name, row.address, t("propType_" + row.type)].some(
          (value) => value.toLowerCase().includes(term),
        ),
      )
    : list.rows;
  const base = `/${locale}/properties`;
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
    { label: "propActive", href: base, current: !list.archived },
    {
      label: "propArchived",
      href: base + "?archived=1",
      current: list.archived,
    },
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title={t("properties")}
        subtitle={t("propSubtitle")}
        actions={
          <>
            <ExcelActions
              list={list}
              exportRecords={exportRecords}
              apply={(data) => {
                if (list.canCreate && data.sheet === "Property")
                  setAdding(data.values);
              }}
            />
            {list.canCreate && (
              <Button className="btn-neutral" onClick={() => setAdding(true)}>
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
          <nav aria-label={t("status")} className="flex gap-2">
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
          <div className="w-full sm:w-64">
            <SearchBar value={query} onChange={setQuery} />
          </div>
        </div>
        <div className="border-t border-base-300">
          {rows.length ? (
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
                <tr key={row.id} className="hover:bg-base-200">
                  <td className="whitespace-nowrap">{row.code}</td>
                  <td>
                    <Link
                      className="link link-primary font-medium text-primary-text no-underline hover:underline khmer-safe"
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
          ) : (
            <EmptyState>
              {t(list.archived ? "propNoneArchived" : "propNone")}
            </EmptyState>
          )}
        </div>
      </section>
      {adding && (
        <PropertyForm
          initial={adding === true ? undefined : adding}
          onClose={() => setAdding(false)}
          onSaved={(result) => {
            setAdding(false);
            if (result.sample) setNotice(t("propDemoSaved"));
            else router.push(`${base}/${encodeURIComponent(result.id)}`);
          }}
        />
      )}
    </div>
  );
}
