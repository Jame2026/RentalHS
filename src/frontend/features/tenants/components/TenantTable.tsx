import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { DataTable } from "@/frontend/components/ui/DataTable";
import { Button } from "@/frontend/components/ui/Button";
import { RoomStatusBadge } from "@/frontend/features/rooms/RoomStatusBadge";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { ArrowDownTrayIcon } from "@/frontend/lib/icons";
import type { TenantAssignment, TenantActions } from "../types/tenant.types";

// The server-rendered download button has no native action until hydration.
const subscribe = () => () => {};

export function TenantTable({
  rows,
  onDetails,
  onDownload,
}: TenantActions & { rows: TenantAssignment[] }) {
  const t = useTranslations();
  const interactive = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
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
            <RoomStatusBadge status={row.status} movesIn={row.movesIn} />
          </td>
          <td>{formatLedgerMoney(row.rentMinor, row.currency)}</td>
          <td>
            {row.tenant && (
              <Button
                className="btn-ghost btn-sm"
                disabled={!interactive}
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
