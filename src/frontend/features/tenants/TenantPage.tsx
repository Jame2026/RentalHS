"use client";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useTenants } from "./hooks/useTenants";
import type { TenantAssignment } from "./types/tenant.types";
import { TenantCard } from "./components/TenantCard";
import { TenantForm } from "./components/TenantForm";
import { TenantDeleteDialog } from "./components/TenantDeleteDialog";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { SearchBar } from "../../components/common/SearchBar";
import { EmptyState } from "../../components/common/EmptyState";

type Props = {
  initial: TenantAssignment[];
  mode: "list" | "create" | "details" | "edit";
  id?: string;
  initialQuery?: string;
};

export function TenantPage({ initial, mode, id, initialQuery = "" }: Props) {
  const rows = useTenants(initial);
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [unit, setUnit] = useState("");
  const [removing, setRemoving] = useState(false);
  const base = `/${locale}/tenants`;
  const url = (key: string) => base + "/" + encodeURIComponent(key);
  const vacant = rows.filter((r) => !r.tenant);
  const occupied = rows.filter(
    (r) =>
      r.tenant &&
      [r.unit, r.tenant].some((v) =>
        v.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  if (mode === "list")
    return (
      <>
        <div className="flex flex-wrap gap-4 justify-between items-center mb-5">
          <h1 className="text-3xl">{t("tenants")}</h1>
          <SearchBar value={query} onChange={setQuery} />
          <Link className="btn btn-primary" href={base + "/create"}>
            {t("assign")}
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {occupied.map((row) => (
            <Link
              className="panel p-5 hover:border-teal-600"
              key={row.id}
              href={url(row.id)}
            >
              <TenantCard row={row} />
              <span className="link mt-3 inline-block">{t("details")}</span>
            </Link>
          ))}
        </div>
        {!occupied.length && <EmptyState>{t("noTenants")}</EmptyState>}
      </>
    );
  const creating = mode === "create";
  const row = creating
    ? (vacant.find((r) => r.id === unit) ?? vacant[0])
    : rows.find((r) => r.id === id && r.tenant);
  if (!creating && !row) notFound();
  return (
    <section className="panel mx-auto max-w-lg grid gap-5 p-7">
      <Link className="link" href={base}>
        {t("tenants")}
      </Link>
      <h1 className="text-2xl">
        {t(creating ? "assign" : mode === "edit" ? "edit" : "details")}
      </h1>
      {!row ? (
        <Link className="link" href={`/${locale}/rooms`}>
          {t("noVacancy")}
        </Link>
      ) : (
        <>
          {creating ? (
            <label>
              {t("unit")}
              <Select
                className="w-full mt-2"
                value={row.id}
                onChange={(e) => setUnit(e.target.value)}
              >
                {vacant.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.unit}
                  </option>
                ))}
              </Select>
            </label>
          ) : (
            <TenantCard row={row} />
          )}
          {mode === "details" ? (
            <>
              <Link className="btn btn-primary" href={url(row.id) + "/edit"}>
                {t("edit")}
              </Link>
              <Button
                className="btn-outline btn-error"
                onClick={() => setRemoving(true)}
              >
                {t("remove")}
              </Button>
              {removing && (
                <TenantDeleteDialog
                  row={row}
                  onCancel={() => setRemoving(false)}
                  onDone={() => router.replace(base)}
                />
              )}
            </>
          ) : (
            <TenantForm
              key={row.id}
              row={row}
              onClose={() => router.replace(url(row.id))}
            />
          )}
        </>
      )}
    </section>
  );
}
