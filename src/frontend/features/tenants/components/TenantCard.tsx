import { useTranslations } from "next-intl";
import { CurrencyDisplay } from "@/frontend/components/common/CurrencyDisplay";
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
      <dd>
        <CurrencyDisplay amount={row.rent} />
      </dd>
    </dl>
  );
}
