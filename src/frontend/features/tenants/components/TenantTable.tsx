import { roomStatus } from "@/shared/constants/statuses";
import { useTranslations } from "next-intl";
import { DataTable } from "@/frontend/components/ui/DataTable";
import { Button } from "@/frontend/components/ui/Button";
import { Badge } from "@/frontend/components/ui/Badge";
import { CurrencyDisplay } from "@/frontend/components/common/CurrencyDisplay";
import { ArrowDownTrayIcon } from "@/frontend/lib/icons";
import type { TenantAssignment, TenantActions } from "../types/tenant.types";
export function TenantTable({
  rows,
  onDetails,
  onDownload,
}: TenantActions & { rows: TenantAssignment[] }) {
  const t = useTranslations();
  return (
    <DataTable
      columns={["unit", "tenant", "status", "income", "invoice"].map((k) =>
        t(k),
      )}
    >
      {rows.map((row) => (
        <tr key={row.id}>
          <td>
            <Button
              className="btn-link text-base-content px-0"
              aria-label={t("details") + " " + row.unit}
              onClick={() => onDetails(row)}
            >
              {row.unit}
            </Button>
          </td>
          <td className="break-all">{row.tenant || "—"}</td>
          <td>
            <Badge
              className={
                row.tenant
                  ? "badge-success badge-soft"
                  : "badge-warning badge-soft"
              }
            >
              {t(roomStatus(row.tenant))}
            </Badge>
          </td>
          <td>
            <CurrencyDisplay amount={row.rent} />
          </td>
          <td>
            {row.tenant && (
              <Button
                className="btn-ghost btn-sm"
                onClick={() => onDownload(row)}
              >
                <ArrowDownTrayIcon className="size-4" />
                PDF
              </Button>
            )}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}
