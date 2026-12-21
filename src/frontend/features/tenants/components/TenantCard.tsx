import { useTranslations } from "next-intl";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import type { TenantAssignment } from "../types/tenant.types";
export function TenantCard({ row }: { row: TenantAssignment }) {
  const t = useTranslations();
  return (
    <dl className="grid grid-cols-2 gap-3 break-words">
      <dt>{t("unit")}</dt>
      <dd>{row.unit}</dd>
      <dt>{t("tenant")}</dt>
      <dd>{row.tenant || t("vacant")}</dd>
      <dt>{t("income")}</dt>
      <dd>{formatLedgerMoney(row.rentMinor, row.currency)}</dd>
    </dl>
  );
}
