"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { PlusIcon } from "@/frontend/lib/icons";
import { LedgerPaymentModal } from "@/frontend/features/tenant-ledger";
import { RecordPaymentModal } from "./RecordPaymentModal";

// On a tenant ledger the payment is recorded for that tenant.
const ledgerTenant = (path: string) =>
  /^\/[a-z]{2}\/tenants\/([^/]+)\/ledger\/?$/.exec(path)?.[1];

export function RecordPaymentButton() {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const tenantId = ledgerTenant(usePathname());
  return (
    <>
      <button
        type="button"
        className="btn btn-payment btn-sm h-10 px-3"
        onClick={() => setOpen(true)}
      >
        <PlusIcon aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">{t("recordPayment")}</span>
        <span className="sr-only sm:hidden">{t("recordPayment")}</span>
      </button>
      {open &&
        (tenantId ? (
          <LedgerPaymentModal
            tenantId={decodeURIComponent(tenantId)}
            onClose={() => setOpen(false)}
          />
        ) : (
          <RecordPaymentModal onClose={() => setOpen(false)} />
        ))}
    </>
  );
}
