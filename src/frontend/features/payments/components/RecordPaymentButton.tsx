"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { PlusIcon } from "@/frontend/lib/icons";

// On a tenant ledger the payment desk opens pre-selected for that tenant.
const ledgerTenant = (path: string) =>
  /^\/[a-z]{2}\/tenants\/([^/]+)\/ledger\/?$/.exec(path)?.[1];

export function RecordPaymentButton() {
  const t = useTranslations();
  const locale = useLocale();
  const tenantId = ledgerTenant(usePathname());
  const href = tenantId
    ? `/${locale}/payments/new?tenantId=${encodeURIComponent(decodeURIComponent(tenantId))}`
    : `/${locale}/payments/new`;
  return (
    <Link href={href} className="btn btn-payment btn-sm h-10 px-3">
      <PlusIcon aria-hidden="true" className="size-4" />
      <span className="hidden sm:inline">{t("recordPayment")}</span>
      <span className="sr-only sm:hidden">{t("recordPayment")}</span>
    </Link>
  );
}
