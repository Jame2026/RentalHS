"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowPathIcon,
  BoltIcon,
  DocumentTextIcon,
} from "@/frontend/lib/icons";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";

const outline =
  "btn btn-sm h-10 min-h-10 rounded-lg border-base-300 bg-base-100 font-semibold text-base-content";

export function BillingPageHeader({
  period,
  label,
  propertyId,
  canCheckOverdue,
  onOverdue,
}: {
  period: string;
  label: string;
  propertyId: string;
  canCheckOverdue: boolean;
  onOverdue: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const query = new URLSearchParams({ period });
  if (propertyId) query.set("propertyId", propertyId);
  return (
    <PageHeader
      title={t("billingPageTitle")}
      subtitle={t("billingPeriodSubtitle", { period: label })}
      actions={
        <>
          <Link className={outline} href={`/${locale}/meter-readings?${query}`}>
            <BoltIcon aria-hidden="true" className="size-4" />
            {t("billingMeterReadings")}
          </Link>
          <Link className={outline} href={`/${locale}/invoices?${query}`}>
            <DocumentTextIcon aria-hidden="true" className="size-4" />
            {t("billingViewInvoices", { period: label })}
          </Link>
          {canCheckOverdue && (
            <button
              type="button"
              className="btn btn-warning btn-sm h-10 min-h-10 rounded-lg font-semibold text-slate-900"
              onClick={onOverdue}
            >
              <ArrowPathIcon aria-hidden="true" className="size-4" />
              {t("billingOverdueCheck")}
            </button>
          )}
        </>
      }
    />
  );
}
