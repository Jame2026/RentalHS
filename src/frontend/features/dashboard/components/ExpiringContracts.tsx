"use client";
import { useTranslations } from "next-intl";
import type { ContractRow } from "@/shared/types/dashboard.types";
import { formatDayMonthYear } from "@/shared/utils/date";
import { DashboardTable } from "./DashboardTable";
import { StatusBadge, useStatusOptions } from "./StatusBadge";

export function ExpiringContracts({ rows }: { rows: ContractRow[] }) {
  const t = useTranslations();
  const options = useStatusOptions(["expiring", "active"]);
  return (
    <DashboardTable
      title={t("expiringContracts")}
      href="/contracts"
      rows={rows}
      rowLabel={(row) => row.tenant}
      searchText={(row) => `${row.tenant} ${row.unit}`}
      status={{ of: (row) => row.status, options }}
      columns={[
        { key: "tenant", label: t("tenant"), render: (row) => row.tenant },
        { key: "unit", label: t("unit"), render: (row) => row.unit },
        {
          key: "end",
          label: t("colEndDate"),
          render: (row) => formatDayMonthYear(row.endDate),
        },
        {
          key: "left",
          label: t("colDaysLeft"),
          align: "end",
          render: (row) => row.daysLeft,
        },
        {
          key: "status",
          label: t("status"),
          render: (row) => <StatusBadge status={row.status} />,
        },
      ]}
    />
  );
}
