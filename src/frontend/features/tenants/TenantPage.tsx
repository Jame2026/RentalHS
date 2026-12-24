"use client";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useTenants } from "./hooks/useTenants";
import type {
  TenantProfile,
  UnassignedTenant,
} from "@/shared/types/tenant-profile.types";
import { PageHeader } from "../../components/layouts/PageHeader";
import { Alert } from "../../components/ui/Alert";
import { useAuth } from "../../hooks/useAuth";
import type { TenantAssignment } from "./types/tenant.types";
import { photoUrl, TenantPhoto } from "./components/TenantPhoto";
import { TenantCard } from "./components/TenantCard";
import { TenantEditForm } from "./components/TenantEditForm";
import { TenantDeleteDialog } from "./components/TenantDeleteDialog";
import { Button } from "../../components/ui/Button";
import { SearchBar } from "../../components/common/SearchBar";
import { EmptyState } from "../../components/common/EmptyState";

type Props = {
  initial: TenantAssignment[];
  mode: "list" | "details" | "edit";
  id?: string;
  initialQuery?: string;
  profile?: TenantProfile | null;
  unassigned?: UnassignedTenant[];
};

export function TenantPage({
  initial,
  mode,
  id,
  initialQuery = "",
  profile = null,
  unassigned = [],
}: Props) {
  const { demo } = useAuth();
  const rows = useTenants(initial);
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [removing, setRemoving] = useState(false);
  const base = `/${locale}/tenants`;
  const url = (key: string) => base + "/" + encodeURIComponent(key);
  // Read from the server's rows: the shared list may lack a new tenant's ID.
  const ledgerUrl = (key: string) => {
    const tenantId = initial.find((r) => r.id === key)?.ledgerTenantId;
    return tenantId && url(tenantId) + "/ledger";
  };
  const occupied = rows.filter(
    (r) =>
      r.tenant &&
      [r.unit, r.tenant, r.tenantKm ?? ""].some((v) =>
        v.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  const waiting = unassigned.filter((person) =>
    [person.name, person.nameKm, person.phone].some((value) =>
      value.toLowerCase().includes(query.trim().toLowerCase()),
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
          {occupied.map((row) => {
            const ledger = ledgerUrl(row.id);
            return (
              <div className="panel p-5" key={row.id}>
                <TenantCard row={row} />
                <div className="mt-4 flex flex-wrap gap-2">
                  {ledger && (
                    <Link className="btn btn-sm btn-primary" href={ledger}>
                      {t("ledgerAccountLedger")}
                    </Link>
                  )}
                  <Link className="btn btn-sm btn-outline" href={url(row.id)}>
                    {t("details")}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
        {waiting.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-4 text-xl khmer-safe">{t("tenNoRoom")}</h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {waiting.map((person) => (
                <Link
                  className="panel flex items-center gap-4 p-5 hover:border-teal-600"
                  key={person.tenantId}
                  href={`${base}/create?tenant=${encodeURIComponent(person.tenantId)}`}
                >
                  <TenantPhoto
                    src={person.hasPhoto ? photoUrl(person.tenantId) : null}
                    className="size-14"
                  />
                  <span className="grid min-w-0 gap-1">
                    <span className="font-medium break-words">
                      {person.name}
                    </span>
                    <span className="text-sm text-secondary-text">
                      {person.phone}
                    </span>
                    <span className="link text-sm">{t("regAssignTitle")}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {!occupied.length && !waiting.length && (
          <EmptyState>{t("noTenants")}</EmptyState>
        )}
      </>
    );
  const row = rows.find((r) => r.id === id && r.tenant);
  if (!row) notFound();
  const ledger = ledgerUrl(row.id);
  if (mode === "edit")
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <Link className="link justify-self-start text-sm" href={url(row.id)}>
          {t("details")}
        </Link>
        <PageHeader title={t("edit")} subtitle={`${t("unit")} ${row.unit}`} />
        {demo && <Alert tone="info">{t("tenEditDemo")}</Alert>}
        {/* A newer version starts the form again. */}
        <TenantEditForm
          key={profile?.version ?? row.id}
          row={row}
          profile={profile}
          back={url(row.id)}
        />
      </div>
    );
  return (
    <section className="panel mx-auto max-w-lg grid gap-5 p-7">
      <Link className="link" href={base}>
        {t("tenants")}
      </Link>
      <h1 className="text-2xl">{t("details")}</h1>
      {profile?.hasPhoto && (
        <TenantPhoto src={photoUrl(profile.tenantId, profile.version)} />
      )}
      <TenantCard row={row} />
      {profile && (
        <dl className="grid grid-cols-2 gap-3 break-words">
          <dt>{t("tenPhone")}</dt>
          <dd>{profile.phone || "—"}</dd>
          <dt>{t("tenEmail")}</dt>
          <dd className="min-w-0 break-words">{profile.email || "—"}</dd>
          <dt>{t("regGender")}</dt>
          <dd>{profile.gender ? t("regGender_" + profile.gender) : "—"}</dd>
          <dt>{t("regEmergency")}</dt>
          <dd className="min-w-0 break-words">
            {[
              profile.emergency.name,
              profile.emergency.relationship,
              profile.emergency.phone,
            ]
              .filter(Boolean)
              .join(" · ") || "—"}
          </dd>
        </dl>
      )}
      {ledger && (
        <Link className="btn btn-primary" href={ledger}>
          {t("ledgerAccountLedger")}
        </Link>
      )}
      <Link
        className={ledger ? "btn btn-outline" : "btn btn-primary"}
        href={url(row.id) + "/edit"}
      >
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
    </section>
  );
}
