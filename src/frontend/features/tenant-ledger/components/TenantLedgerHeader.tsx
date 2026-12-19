"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeftIcon } from "@/frontend/lib/icons";
import type { LedgerTenant } from "../types/tenant-ledger.types";

export function TenantLedgerHeader({
  tenant,
  actions,
}: {
  tenant?: LedgerTenant;
  actions: React.ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const extra = tenant
    ? [tenant.property, tenant.room, tenant.contract]
        .filter(Boolean)
        .join(" · ")
    : "";
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <Link
          href={`/${locale}/tenants`}
          className="inline-flex items-center gap-1 text-sm text-secondary-text hover:text-base-content"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {t("ledgerBack")}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold khmer-safe">
          {t("ledgerTitle")}
        </h1>
        {tenant ? (
          <p className="mt-1 text-sm text-secondary-text khmer-safe">
            <span className="font-medium text-base-content">{tenant.name}</span>
            {" · "}
            <span className="tabular-nums">{tenant.code}</span>
            {extra && <span className="hidden sm:inline"> · {extra}</span>}
            {tenant.status === "former" && (
              <span className="badge badge-ghost badge-sm ml-2">
                {t("ledgerTenantStatus_former")}
              </span>
            )}
          </p>
        ) : (
          <span className="skeleton mt-2 block h-4 w-48" />
        )}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </header>
  );
}
