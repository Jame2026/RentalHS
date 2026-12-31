"use client";
import { useTranslations } from "next-intl";
import type { MaintenanceRow } from "@/shared/types/dashboard.types";
import { formatDayMonthYear } from "@/shared/utils/date";
import { DashboardTable } from "./DashboardTable";
import { StatusBadge, useStatusOptions } from "./StatusBadge";

const issueKeys = {
  water: "issueWater",
  ac: "issueAc",
  light: "issueLight",
  door: "issueDoor",
} as const;

export function MaintenanceRequests({ rows }: { rows: MaintenanceRow[] }) {
  const t = useTranslations();
  const options = useStatusOptions(["open", "inProgress", "done"]);
  const description = (row: MaintenanceRow) =>
    row.description ?? (row.issue ? t(issueKeys[row.issue]) : "—");
  return (
    <DashboardTable
      title={t("maintenanceRequests")}
      href="/maintenance"
      rows={rows}
      rowLabel={(row) => description(row) + " · " + row.unit}
      searchText={(row) => `${description(row)} ${row.unit}`}
      status={{ of: (row) => row.status, options }}
      columns={[
        {
          key: "issue",
          label: t("colRequest"),
          render: description,
        },
        { key: "unit", label: t("unit"), render: (row) => row.unit },
        {
          key: "priority",
          label: t("colPriority"),
          render: (row) => row.priority ? <StatusBadge status={row.priority} /> : "—",
        },
        {
          key: "status",
          label: t("status"),
          render: (row) => <StatusBadge status={row.status} />,
        },
        {
          key: "date",
          label: t("colDate"),
          render: (row) => formatDayMonthYear(row.date),
        },
      ]}
    />
  );
}
