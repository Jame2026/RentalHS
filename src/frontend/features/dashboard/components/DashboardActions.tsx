"use client";
import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { Rental } from "@/shared/schemas/room.schema";
import { BoltIcon, KeyIcon, PlusIcon } from "@/frontend/lib/icons";
import { AssignTenantModal } from "../../tenants/components/AssignTenantModal";
import { GenerateBillingModal } from "../../invoices/components/GenerateBillingModal";

type Dialog = "room" | "billing" | null;

export function DashboardActions({
  rows,
  canAssign,
  canBill,
}: {
  rows: Rental[];
  canAssign: boolean;
  canBill: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const outline = "btn btn-sm h-9 border-base-300 bg-base-100 font-semibold";
  return (
    <>
      {canAssign && (
        <>
          <Link className={outline} href={`/${locale}/tenants/create`}>
            <PlusIcon aria-hidden="true" className="size-4" />
            {t("addTenantAction")}
          </Link>
          <button
            type="button"
            className={outline}
            onClick={() => setDialog("room")}
          >
            <KeyIcon aria-hidden="true" className="size-4" />
            {t("assignRoom")}
          </button>
        </>
      )}
      {canBill && (
        <button
          type="button"
          className="btn btn-primary btn-sm h-9"
          onClick={() => setDialog("billing")}
        >
          <BoltIcon aria-hidden="true" className="size-4" />
          {t("generateBilling")}
        </button>
      )}
      {dialog === "room" && <AssignTenantModal rows={rows} onClose={close} />}
      {dialog === "billing" && (
        <GenerateBillingModal rows={rows} onClose={close} />
      )}
    </>
  );
}
